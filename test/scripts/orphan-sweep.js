/* Teste da limpeza de uploads orfaos, in-process (sem servidor). Rode: npx tsx test/scripts/orphan-sweep.js */
require('../../srv/configs/module-alias');
const cds = require('@sap/cds');
const { oMediaServiceFactory } = require('../../srv/factories/services/media');

const GERAL = '00000000-0000-4000-8000-000000000001';
const DAVI = 'a0000000-0000-4000-8000-000000000001';
const DAY_MILLIS = 24 * 60 * 60 * 1000;
const ENTITY = 'apps.dflc.resenha.entities.MessageAttachments';

function check(sName, bOk, oDetail) {
    console.log(`${bOk ? 'OK  ' : 'FAIL'} ${sName}${bOk ? '' : ' -> ' + JSON.stringify(oDetail)}`);

    if (!bOk) {
        process.exitCode = 1;
    }
}

async function insertOrphan(sId, sCreatedAt) {
    await cds.run(INSERT.into(ENTITY).entries({ ID: sId, Conversation_ID: GERAL, Uploader_ID: DAVI, Kind: 'File', MimeType: 'application/pdf', FileName: 'orfao.pdf', Size: 10 }));
    await cds.run(UPDATE(ENTITY).set({ createdAt: sCreatedAt }).where({ ID: sId }));
}

async function exists(sId) {
    return !!(await cds.run(SELECT.one.from(ENTITY).columns('ID').where({ ID: sId })));
}

(async () => {
    await cds.connect.to('db');
    await cds.deploy(await cds.load('*')).to('db');

    const sOld = cds.utils.uuid();
    const sFresh = cds.utils.uuid();

    await insertOrphan(sOld, new Date(Date.now() - 2 * DAY_MILLIS).toISOString());
    await insertOrphan(sFresh, new Date().toISOString());

    const oResult = await oMediaServiceFactory.removeOrphanUploads(new Date());

    check('removeOrphanUploads devolve a contagem de orfaos removidos', oResult.isRight() && oResult.value >= 1, oResult.isRight() ? oResult.value : oResult.value.message);
    check('orfao com mais de 24 h foi removido', !(await exists(sOld)));
    check('orfao recente foi mantido', await exists(sFresh));

    process.exit(process.exitCode || 0);
})().catch((oError) => {
    console.error(oError);
    process.exit(1);
});
