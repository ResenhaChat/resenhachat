import cds from '@sap/cds';
import { SWEEP_FIRST_RUN_MILLIS, SWEEP_INTERVAL_MILLIS } from '@/constants/media';
import { oMediaServiceFactory } from '@/factories/services/media';
import { oViewOnceServiceFactory } from '@/factories/services/view-once';
import { oLinkPreviewServiceFactory } from '@/factories/services/link-preview';

const oLog = cds.log('media');

let bRunning = false;

export function scheduleSweeps(): void {

    const oFirst = setTimeout(runSweeps, SWEEP_FIRST_RUN_MILLIS);
    const oTimer = setInterval(runSweeps, SWEEP_INTERVAL_MILLIS);

    oFirst.unref();
    oTimer.unref();

}


function runSweeps(): void {

    if (bRunning) {
        return;
    }

    bRunning = true;

    sweepAll()
        .catch((oError: unknown) => oLog.error('Falha na limpeza periódica de mídia.', oError))
        .finally(() => { bRunning = false; });

}


async function sweepAll(): Promise<void> {

    await sweepOrphanUploads();
    await sweepExhaustedViews();
    await sweepLinkPreviews();

}


async function sweepLinkPreviews(): Promise<void> {

    const oResult = await oLinkPreviewServiceFactory.removeStale(new Date());

    if (oResult.isLeft()) {
        oLog.warn('Limpeza de prévias de links não concluída.', oResult.value.message);
        return;
    }

    if (oResult.value > 0) {
        oLog.info(`Prévias de links removidas: ${oResult.value}.`);
    }

}


async function sweepOrphanUploads(): Promise<void> {

    const oResult = await oMediaServiceFactory.removeOrphanUploads(new Date());

    if (oResult.isLeft()) {
        oLog.warn('Limpeza de uploads órfãos não concluída.', oResult.value.message);
        return;
    }

    if (oResult.value > 0) {
        oLog.info(`Uploads órfãos removidos: ${oResult.value}.`);
    }

}


async function sweepExhaustedViews(): Promise<void> {

    const oResult = await oViewOnceServiceFactory.expireExhausted();

    if (oResult.isLeft()) {
        oLog.warn('Varredura de visualizações únicas não concluída.', oResult.value.message);
        return;
    }

    if (oResult.value > 0) {
        oLog.info(`Visualizações únicas esgotadas apagadas: ${oResult.value}.`);
    }

}
