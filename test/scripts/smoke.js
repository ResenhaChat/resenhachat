/* Teste de fumaca. Suba o servidor (npx cds-tsx serve all --port 4004) e rode: node test/scripts/smoke.js */
const WebSocket = require('ws');
const sharp = require('sharp');

const HOST = process.env.RESENHA_HOST || 'localhost:4004';
const GERAL = '00000000-0000-4000-8000-000000000001';
const PROJETO = '00000000-0000-4000-8000-000000000002';
const DAVI = 'a0000000-0000-4000-8000-000000000001';
const ANA = 'a0000000-0000-4000-8000-000000000002';
const JOAO = 'a0000000-0000-4000-8000-000000000003';

async function http(method, path, token, body) {
    const oResponse = await fetch(`http://${HOST}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined
    });
    const sText = await oResponse.text();

    return { status: oResponse.status, body: sText ? JSON.parse(sText) : null };
}

async function login(Login) {
    const oResult = await http('POST', '/auth/login', null, { Login, Password: '123456' });

    return oResult.body.AccessToken;
}

function connect(token) {
    return new Promise((resolve, reject) => {
        const oSocket = new WebSocket(`ws://${HOST}/ws?token=${token}`);
        const aEvents = [];

        oSocket.on('message', (oData) => aEvents.push(JSON.parse(oData.toString())));
        oSocket.on('open', () => resolve({ socket: oSocket, events: aEvents }));
        oSocket.on('unexpected-response', (_req, oRes) => reject(new Error(`ws rejected ${oRes.statusCode}`)));
        oSocket.on('error', reject);
    });
}

const wait = (iMs) => new Promise((resolve) => setTimeout(resolve, iMs));

function check(sName, bOk, oDetail) {
    console.log(`${bOk ? 'OK  ' : 'FAIL'} ${sName}${bOk ? '' : ' -> ' + JSON.stringify(oDetail)}`);

    if (!bOk) {
        process.exitCode = 1;
    }
}

const find = (aRows, sId) => aRows.find((oRow) => oRow.ID === sId);

async function raw(sMethod, sPath, sToken, Body, oHeaders = {}) {
    const oResponse = await fetch(`http://${HOST}${sPath}`, {
        method: sMethod,
        headers: { ...(sToken ? { Authorization: `Bearer ${sToken}` } : {}), ...oHeaders },
        body: Body
    });

    return { status: oResponse.status, headers: oResponse.headers, buffer: Buffer.from(await oResponse.arrayBuffer()) };
}

async function mediaTokenOf(Login) {
    const oResult = await http('POST', '/auth/login', null, { Login, Password: '123456' });

    return oResult.body.MediaToken;
}

const createUpload = (sToken, Body) => http('POST', '/service/Chat/CreateUpload', sToken, Body);

const sendUpload = (sToken, Body) => http('POST', '/service/Chat/SendMessage', sToken, Body);

const CACHE_HEADER = 'private, max-age=31536000, immutable';

async function mediaChecks(sDavi, sAna, sJoao, oAnaWs) {
    const sDaviMt = await mediaTokenOf('davi');
    const sAnaMt = await mediaTokenOf('ana@resenha.dev');
    const sJoaoMt = await mediaTokenOf('joao');
    const sPng = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#2a7' } }).png().toBuffer();
    const sJpeg = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#36c' } }).jpeg().toBuffer();
    const sPdf = Buffer.from('%PDF-1.4 relatorio de teste');

    const oImageUpload = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Image', MimeType: 'image/png', FileName: 'foto.png', Size: sPng.length });
    const sImageId = oImageUpload.body.ID;
    check('CreateUpload devolve ID', oImageUpload.status === 200 && !!sImageId, oImageUpload);
    check('PUT Content grava (204)', (await raw('PUT', `/service/Chat/Uploads(${sImageId})/Content`, sDavi, sPng, { 'Content-Type': 'image/png' })).status === 204);
    const oImage = await http('GET', `/service/Chat/Uploads(${sImageId})`, sDavi);
    check('imagem regravada em webp 800x600', oImage.body.MimeType === 'image/webp' && oImage.body.Width === 800 && oImage.body.Height === 600, oImage.body);

    const oSent = await sendUpload(sDavi, { Conversation_ID: GERAL, Upload_ID: sImageId });
    check('SendMessage com Upload_ID sem texto', oSent.status < 300 && oSent.body.Kind === 'Image', oSent);
    const oExpanded = await http('GET', `/service/Chat/Messages?$filter=ID eq ${oSent.body.ID}&$expand=Attachment`, sDavi);
    const sAttachmentId = oExpanded.body.value?.[0]?.Attachment?.ID;
    check('Messages $expand=Attachment traz o anexo', !!sAttachmentId, oExpanded.body);

    const oThumb = await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Thumbnail?mt=${sDaviMt}`);
    check('Thumbnail com mt = 200 image/webp', oThumb.status === 200 && oThumb.headers.get('content-type') === 'image/webp', oThumb.status);
    check('Thumbnail com cache immutable e nosniff', oThumb.headers.get('cache-control') === CACHE_HEADER && oThumb.headers.get('x-content-type-options') === 'nosniff', oThumb.headers.get('cache-control'));
    check('Thumbnail sem token = 401', (await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Thumbnail`)).status === 401);
    const oContent = await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Content?mt=${sDaviMt}`);
    check('Content inline com o MIME real', oContent.status === 200 && oContent.headers.get('content-type') === 'image/webp' && oContent.headers.get('content-disposition').startsWith('inline'), oContent.status);
    check('imagem com download=1 sai como attachment', (await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Content?mt=${sDaviMt}&download=1`)).headers.get('content-disposition').startsWith('attachment'));
    check('token de acesso em mt = 401', (await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Content?mt=${sDavi}`)).status === 401);
    check('token de midia no Authorization = 401', (await raw('GET', '/service/Chat/Conversations', sDaviMt)).status === 401);
    const oProjectUpload = await createUpload(sDavi, { Conversation_ID: PROJETO, Kind: 'Image', MimeType: 'image/png', FileName: 'projeto.png', Size: sPng.length });
    await raw('PUT', `/service/Chat/Uploads(${oProjectUpload.body.ID})/Content`, sDavi, sPng, { 'Content-Type': 'image/png' });
    const oProjectSent = await sendUpload(sDavi, { Conversation_ID: PROJETO, Upload_ID: oProjectUpload.body.ID });
    const oProjectExpanded = await http('GET', `/service/Chat/Messages?$filter=ID eq ${oProjectSent.body.ID}&$expand=Attachment`, sDavi);
    const sProjectAttachmentId = oProjectExpanded.body.value?.[0]?.Attachment?.ID;
    check('joao nao le anexo de grupo alheio (403/404)', [403, 404].includes((await raw('GET', `/service/Chat/Attachments(${sProjectAttachmentId})/Content?mt=${sJoaoMt}`)).status));
    check('joao nao le metadado de anexo de grupo alheio', [403, 404].includes((await http('GET', `/service/Chat/Attachments(${sProjectAttachmentId})`, sJoao)).status));

    check('arquivo acima de 25 MB = 413', (await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'File', MimeType: 'application/pdf', FileName: 'grande.pdf', Size: 26 * 1024 * 1024 })).status === 413);
    const oDeclared = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Image', MimeType: 'image/png', FileName: 'pequena.png', Size: 100 });
    check('PUT acima do Size declarado = 413', (await raw('PUT', `/service/Chat/Uploads(${oDeclared.body.ID})/Content`, sDavi, sPng, { 'Content-Type': 'image/png' })).status === 413);
    const oMismatchUpload = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Image', MimeType: 'image/png', FileName: 'troca.png', Size: sPng.length });
    check('PUT com Content-Type diferente = 400', (await raw('PUT', `/service/Chat/Uploads(${oMismatchUpload.body.ID})/Content`, sDavi, sPng, { 'Content-Type': 'image/jpeg' })).status === 400);
    check('extensao executavel = 400', (await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'File', MimeType: 'application/octet-stream', FileName: 'virus.exe', Size: 100 })).status === 400);
    check('MIME svg em imagem = 400', (await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Image', MimeType: 'image/svg+xml', FileName: 'x.svg', Size: 100 })).status === 400);
    check('largura acima de 10000 = 400', (await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Video', MimeType: 'video/mp4', FileName: 'v.mp4', Size: 100, Width: 20000 })).status === 400);
    check('duracao acima de 3600 = 400', (await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Video', MimeType: 'video/mp4', FileName: 'v.mp4', Size: 100, DurationSeconds: 4000 })).status === 400);

    const oPending = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Image', MimeType: 'image/png', FileName: 'pendente.png', Size: 100 });
    check('SendMessage antes do envio concluido = 400', (await sendUpload(sDavi, { Conversation_ID: GERAL, Upload_ID: oPending.body.ID })).status === 400);
    check('reenvio do mesmo upload = 409', (await sendUpload(sDavi, { Conversation_ID: GERAL, Upload_ID: sImageId })).status === 409);

    const oPdfUpload = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'File', MimeType: 'application/pdf', FileName: 'relatorio.pdf', Size: sPdf.length });
    check('PUT do PDF = 204', (await raw('PUT', `/service/Chat/Uploads(${oPdfUpload.body.ID})/Content`, sDavi, sPdf, { 'Content-Type': 'application/pdf' })).status === 204);
    check('upload de outra conversa = 403', (await sendUpload(sDavi, { Conversation_ID: PROJETO, Upload_ID: oPdfUpload.body.ID })).status === 403);
    const oPdfSent = await sendUpload(sDavi, { Conversation_ID: GERAL, Text: 'Segue o relatorio', Upload_ID: oPdfUpload.body.ID });
    check('SendMessage com legenda no PDF', oPdfSent.status < 300 && oPdfSent.body.Text === 'Segue o relatorio' && oPdfSent.body.Kind === 'File', oPdfSent);
    const oLast = await http('GET', `/service/Chat/Conversations(${GERAL})?$select=LastMessage`, sDavi);
    check('LastMessage da midia com legenda', (oLast.body.LastMessage ?? '').includes('Segue o relatorio'), oLast.body);

    const oPdfExpanded = await http('GET', `/service/Chat/Messages?$filter=ID eq ${oPdfSent.body.ID}&$expand=Attachment`, sDavi);
    const oFile = await raw('GET', `/service/Chat/Attachments(${oPdfExpanded.body.value?.[0]?.Attachment?.ID})/Content?mt=${sDaviMt}`);
    check('PDF baixa como attachment octet-stream', oFile.status === 200 && oFile.headers.get('content-type') === 'application/octet-stream' && oFile.headers.get('content-disposition') === "attachment; filename*=UTF-8''relatorio.pdf", oFile.headers.get('content-disposition'));

    const oBefore = await http('GET', `/service/Chat/Me(${ANA})?$select=AvatarVersion`, sAna);
    const iBefore = oBefore.body.AvatarVersion;
    check('PUT avatar do proprio perfil = 204', (await raw('PUT', `/service/Chat/Me(${ANA})/Avatar`, sAna, sJpeg, { 'Content-Type': 'image/jpeg' })).status === 204);
    const oAfterPut = await http('GET', `/service/Chat/Me(${ANA})?$select=AvatarVersion`, sAna);
    check('AvatarVersion incrementa no PUT', oAfterPut.body.AvatarVersion === iBefore + 1, oAfterPut.body);
    const oAvatar = await raw('GET', `/service/Chat/People(${ANA})/Avatar?v=${iBefore + 1}&mt=${sAnaMt}`);
    check('avatar GET 200 image/webp com cache', oAvatar.status === 200 && oAvatar.headers.get('content-type') === 'image/webp' && oAvatar.headers.get('cache-control') === CACHE_HEADER, oAvatar.status);
    check('avatar sem token = 401', (await raw('GET', `/service/Chat/People(${ANA})/Avatar`)).status === 401);
    const sGif = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#000' } }).gif().toBuffer();
    check('avatar em GIF = 400', (await raw('PUT', `/service/Chat/Me(${ANA})/Avatar`, sAna, sGif, { 'Content-Type': 'image/gif' })).status === 400);
    check('PATCH de Avatar em JSON = 400', (await http('PATCH', `/service/Chat/Me(${ANA})`, sAna, { Avatar: 'AAAA' })).status === 400);

    const oGroup = await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Fotos', MemberIds: [ANA] });
    const sGroupId = oGroup.body.ID;
    check('membro comum nao troca a foto do grupo (403)', (await raw('PUT', `/service/Chat/Conversations(${sGroupId})/Avatar`, sAna, sJpeg, { 'Content-Type': 'image/jpeg' })).status === 403);
    check('dono troca a foto do grupo (204)', (await raw('PUT', `/service/Chat/Conversations(${sGroupId})/Avatar`, sDavi, sJpeg, { 'Content-Type': 'image/jpeg' })).status === 204);
    const oGroupRow = await http('GET', `/service/Chat/Conversations(${sGroupId})?$select=AvatarVersion`, sDavi);
    check('AvatarVersion do grupo = 1', oGroupRow.body.AvatarVersion === 1, oGroupRow.body);
    const oGroupMessages = await fetch(`http://${HOST}/service/Chat/Messages?$filter=Conversation_ID eq ${sGroupId}&$orderby=createdAt desc&$top=1`, { headers: { Authorization: `Bearer ${sDavi}`, 'Accept-Language': 'pt-BR' } }).then((oResponse) => oResponse.json());
    check('aviso de troca de foto no grupo (pt-BR)', (oGroupMessages.value?.[0]?.Text ?? '').includes('mudou a foto'), oGroupMessages);
    check('dono remove a foto do grupo (204)', (await raw('DELETE', `/service/Chat/Conversations(${sGroupId})/Avatar`, sDavi)).status === 204);

    const oDirect = await http('POST', '/service/Chat/StartDirect', sDavi, { User_ID: ANA });
    check('avatar de conversa Direct = 403', (await raw('PUT', `/service/Chat/Conversations(${oDirect.body.ID})/Avatar`, sDavi, sJpeg, { 'Content-Type': 'image/jpeg' })).status === 403);
    const oPeerFlags = await http('GET', `/service/Chat/Members?$filter=Conversation_ID eq ${oDirect.body.ID} and User_ID eq ${ANA}&$expand=Conversation`, sDavi);
    check('Direct expõe DirectPeerHasAvatar/Version do par', oPeerFlags.body.value?.[0]?.Conversation?.DirectPeerHasAvatar === true && oPeerFlags.body.value?.[0]?.Conversation?.DirectPeerAvatarVersion === iBefore + 1, oPeerFlags.body);

    const oChannel = await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Channel', Name: 'Canal publico', IsPublic: true, MemberIds: [ANA] });
    check('dono troca a foto do canal publico (204)', (await raw('PUT', `/service/Chat/Conversations(${oChannel.body.ID})/Avatar`, sDavi, sJpeg, { 'Content-Type': 'image/jpeg' })).status === 204);
    const oChannelAvatar = await raw('GET', `/service/Chat/PublicChannels(${oChannel.body.ID})/Avatar?mt=${sJoaoMt}`);
    check('nao membro le a foto do canal publico via PublicChannels', oChannelAvatar.status === 200 && oChannelAvatar.headers.get('content-type') === 'image/webp', oChannelAvatar.status);
    check('nao membro nao le Conversations do canal', [403, 404].includes((await raw('GET', `/service/Chat/Conversations(${oChannel.body.ID})/Avatar?mt=${sJoaoMt}`)).status));

    const oDelete = await raw('DELETE', `/service/Chat/Me(${ANA})/Avatar`, sAna);
    check('DELETE avatar = 204', oDelete.status === 204, oDelete.status);
    const oAfterDelete = await http('GET', `/service/Chat/Me(${ANA})?$select=AvatarVersion,AvatarMimeType`, sAna);
    check('DELETE incrementa AvatarVersion e limpa o MIME', oAfterDelete.body.AvatarVersion === iBefore + 2 && oAfterDelete.body.AvatarMimeType === null, oAfterDelete.body);
    check('avatar removido = 204 sem conteudo', (await raw('GET', `/service/Chat/People(${ANA})/Avatar?mt=${sAnaMt}`)).status === 204);

    await wait(400);
    check('ana recebe user.updated do avatar', oAnaWs.events.some((o) => o.type === 'user.updated' && o.payload.UserId === ANA), oAnaWs.events);
    check('ana recebe conversation.updated do grupo', oAnaWs.events.some((o) => o.type === 'conversation.updated' && o.payload.ConversationId === sGroupId), oAnaWs.events);
}

async function securityChecks(sDavi, sAna, sJoao) {
    const sPng = await sharp({ create: { width: 30, height: 30, channels: 3, background: '#f00' } }).png().toBuffer();
    const sJpg = await sharp({ create: { width: 30, height: 30, channels: 3, background: '#0f0' } }).jpeg().toBuffer();
    const sSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="red"/></svg>');
    const sSmallPdf = Buffer.from('%PDF-1.4 teste');

    const oJpegAsPng = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Image', MimeType: 'image/png', FileName: 'disfarcado.png', Size: sJpg.length });
    check('JPEG declarado como PNG = 400', (await raw('PUT', `/service/Chat/Uploads(${oJpegAsPng.body.ID})/Content`, sDavi, sJpg, { 'Content-Type': 'image/png' })).status === 400);
    const oSvgAsPng = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Image', MimeType: 'image/png', FileName: 'svg.png', Size: sSvg.length });
    check('SVG declarado como PNG = 400', (await raw('PUT', `/service/Chat/Uploads(${oSvgAsPng.body.ID})/Content`, sDavi, sSvg, { 'Content-Type': 'image/png' })).status === 400);
    const oPngAsGif = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Image', MimeType: 'image/gif', FileName: 'nao.gif', Size: sPng.length });
    check('PNG declarado como GIF = 400', (await raw('PUT', `/service/Chat/Uploads(${oPngAsGif.body.ID})/Content`, sDavi, sPng, { 'Content-Type': 'image/gif' })).status === 400);

    const oImageThumb = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Image', MimeType: 'image/png', FileName: 'miniatura.png', Size: sPng.length });
    check('miniatura enviada pelo cliente em Kind Image = 400', (await raw('PUT', `/service/Chat/Uploads(${oImageThumb.body.ID})/Thumbnail`, sDavi, sJpg, { 'Content-Type': 'image/jpeg' })).status === 400);

    check('extensao .hta bloqueada = 400', (await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'File', MimeType: 'application/octet-stream', FileName: 'x.hta', Size: 10 })).status === 400);
    const oNormalized = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'File', MimeType: 'application/pdf', FileName: 'rel\u0001atorio.pdf. ', Size: 10 });
    check('nome normalizado (sem controle e ponto final)', oNormalized.body.FileName === 'relatorio.pdf', oNormalized.body);

    const aQuota = [];
    for (let i = 0; i < 11; i += 1) {
        aQuota.push((await createUpload(sJoao, { Conversation_ID: GERAL, Kind: 'File', MimeType: 'application/pdf', FileName: `cota${i}.pdf`, Size: 10 })).status);
    }
    check('11o upload pendente do mesmo usuario = 429', aQuota[10] === 429 && aQuota.slice(0, 10).every((iStatus) => iStatus === 200), aQuota);

    const oRace = await createUpload(sAna, { Conversation_ID: GERAL, Kind: 'File', MimeType: 'application/pdf', FileName: 'corrida.pdf', Size: sSmallPdf.length });
    await raw('PUT', `/service/Chat/Uploads(${oRace.body.ID})/Content`, sAna, sSmallPdf, { 'Content-Type': 'application/pdf' });
    const [oFirst, oSecond] = await Promise.all([sendUpload(sAna, { Conversation_ID: GERAL, Upload_ID: oRace.body.ID }), sendUpload(sAna, { Conversation_ID: GERAL, Upload_ID: oRace.body.ID })]);
    check('dois envios simultaneos do mesmo upload: um 200 e um 409', [oFirst.status, oSecond.status].sort().join(',') === '200,409', [oFirst.status, oSecond.status]);

    const oDeleteUpload = await createUpload(sAna, { Conversation_ID: GERAL, Kind: 'File', MimeType: 'application/pdf', FileName: 'apagar.pdf', Size: 10 });
    check('DELETE de Content em Uploads = 400', (await raw('DELETE', `/service/Chat/Uploads(${oDeleteUpload.body.ID})/Content`, sAna)).status === 400);

    const oOversized = await createUpload(sAna, { Conversation_ID: GERAL, Kind: 'File', MimeType: 'application/pdf', FileName: 'maior.pdf', Size: 10 });
    const oOversizedPut = await raw('PUT', `/service/Chat/Uploads(${oOversized.body.ID})/Content`, sAna, Buffer.alloc(100, 1), { 'Content-Type': 'application/pdf' });
    check('corpo maior que o Size declarado = 413 sem "0 MB"', oOversizedPut.status === 413 && !oOversizedPut.buffer.toString().includes('0 MB'), oOversizedPut.status);

    const iBefore = (await http('GET', `/service/Chat/Me(${ANA})?$select=AvatarVersion`, sAna)).body.AvatarVersion;
    const sAvatarJpeg = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#36c' } }).jpeg().toBuffer();
    await Promise.all([1, 2].map(() => raw('PUT', `/service/Chat/Me(${ANA})/Avatar`, sAna, sAvatarJpeg, { 'Content-Type': 'image/jpeg' })));
    const iAfter = (await http('GET', `/service/Chat/Me(${ANA})?$select=AvatarVersion`, sAna)).body.AvatarVersion;
    check('dois avatares simultaneos somam +2 (incremento atomico)', iAfter === iBefore + 2, { iBefore, iAfter });
}

async function pdfThumbnailChecks(sAna) {
    const sAnaMt = await mediaTokenOf('ana@resenha.dev');
    const sPdf = Buffer.from('%PDF-1.4 previa de teste');
    const sThumb = await sharp({ create: { width: 64, height: 90, channels: 3, background: '#fff' } }).jpeg().toBuffer();

    const oPdf = await createUpload(sAna, { Conversation_ID: GERAL, Kind: 'File', MimeType: 'application/pdf', FileName: 'previa.pdf', Size: sPdf.length });
    check('PDF: upload criado', !!oPdf.body.ID, oPdf.body);
    check('PDF: PUT Content = 204', (await raw('PUT', `/service/Chat/Uploads(${oPdf.body.ID})/Content`, sAna, sPdf, { 'Content-Type': 'application/pdf' })).status === 204);
    check('PDF: PUT Thumbnail (primeira pagina) = 204', (await raw('PUT', `/service/Chat/Uploads(${oPdf.body.ID})/Thumbnail`, sAna, sThumb, { 'Content-Type': 'image/jpeg' })).status === 204);

    const oSent = await sendUpload(sAna, { Conversation_ID: GERAL, Text: 'Veja o PDF', Upload_ID: oPdf.body.ID });
    const oExpanded = await http('GET', `/service/Chat/Messages?$filter=ID eq ${oSent.body.ID}&$expand=Attachment`, sAna);
    const sAttachmentId = oExpanded.body.value?.[0]?.Attachment?.ID;
    check('PDF: anexo expandido', !!sAttachmentId, oExpanded.body);

    const oThumb = await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Thumbnail?mt=${sAnaMt}`);
    check('PDF: GET Thumbnail = 200 image/webp inline', oThumb.status === 200 && oThumb.headers.get('content-type') === 'image/webp' && oThumb.headers.get('content-disposition') === 'inline', oThumb.headers.get('content-disposition'));

    const oContent = await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Content?mt=${sAnaMt}`);
    check('PDF: Content continua attachment octet-stream', oContent.status === 200 && oContent.headers.get('content-type') === 'application/octet-stream' && oContent.headers.get('content-disposition').startsWith('attachment'), oContent.headers.get('content-disposition'));

    const oTxt = await createUpload(sAna, { Conversation_ID: GERAL, Kind: 'File', MimeType: 'text/plain', FileName: 'nota.txt', Size: 5 });
    await raw('PUT', `/service/Chat/Uploads(${oTxt.body.ID})/Content`, sAna, Buffer.from('nota!'), { 'Content-Type': 'text/plain' });
    check('.txt com miniatura = 400 thumbnailNotAllowed', (await raw('PUT', `/service/Chat/Uploads(${oTxt.body.ID})/Thumbnail`, sAna, sThumb, { 'Content-Type': 'image/jpeg' })).status === 400);
}

async function attachmentIdOf(sToken, sMessageId) {
    const oResult = await http('GET', `/service/Chat/Messages?$filter=ID eq ${sMessageId}&$expand=Attachment`, sToken);

    return oResult.body.value?.[0]?.Attachment?.ID;
}

async function audioChecks(sDavi, sAna) {
    const sWebm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(64, 1)]);
    const sOgg = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(64, 2)]);
    const sAnaMt = await mediaTokenOf('ana@resenha.dev');

    const oWebm = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Audio', MimeType: 'audio/webm', FileName: 'voz.webm', Size: sWebm.length, DurationSeconds: 5 });
    check('CreateUpload de audio webm devolve DurationSeconds', oWebm.status === 200 && oWebm.body.DurationSeconds === 5, oWebm);
    check('PUT audio webm = 204', (await raw('PUT', `/service/Chat/Uploads(${oWebm.body.ID})/Content`, sDavi, sWebm, { 'Content-Type': 'audio/webm' })).status === 204);
    const oAudio = await sendUpload(sDavi, { Conversation_ID: GERAL, Upload_ID: oWebm.body.ID });
    check('SendMessage com audio = Kind Audio', oAudio.status < 300 && oAudio.body.Kind === 'Audio', oAudio);
    const oPtLast = await fetch(`http://${HOST}/service/Chat/Conversations(${GERAL})?$select=LastMessage`, {
        headers: { Authorization: `Bearer ${sDavi}`, 'Accept-Language': 'pt-BR' }
    }).then((oResponse) => oResponse.json());
    check('previa de audio com duracao m:ss (pt-BR)', oPtLast.LastMessage === '🎤 Áudio (0:05)', oPtLast);
    const oContent = await raw('GET', `/service/Chat/Attachments(${await attachmentIdOf(sDavi, oAudio.body.ID)})/Content?mt=${sAnaMt}`);
    check('GET audio webm = 200 com MIME real inline', oContent.status === 200 && oContent.headers.get('content-type') === 'audio/webm' && oContent.headers.get('content-disposition').startsWith('inline'), oContent.status);

    const oOgg = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Audio', MimeType: 'audio/ogg', FileName: 'voz.ogg', Size: sOgg.length, DurationSeconds: 3 });
    await raw('PUT', `/service/Chat/Uploads(${oOgg.body.ID})/Content`, sDavi, sOgg, { 'Content-Type': 'audio/ogg' });
    const oOggSent = await sendUpload(sDavi, { Conversation_ID: GERAL, Upload_ID: oOgg.body.ID });
    const oOggContent = await raw('GET', `/service/Chat/Attachments(${await attachmentIdOf(sDavi, oOggSent.body.ID)})/Content?mt=${sAnaMt}`);
    check('GET audio ogg = 200 audio/ogg', oOggContent.status === 200 && oOggContent.headers.get('content-type') === 'audio/ogg', oOggContent.status);

    check('audio com duracao 0 = 400', (await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Audio', MimeType: 'audio/ogg', FileName: 'a.ogg', Size: 10, DurationSeconds: 0 })).status === 400);
    check('audio com duracao 301 = 400', (await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Audio', MimeType: 'audio/ogg', FileName: 'a.ogg', Size: 10, DurationSeconds: 301 })).status === 400);
    check('audio acima de 6 MB = 413', (await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Audio', MimeType: 'audio/mpeg', FileName: 'a.mp3', Size: 7 * 1024 * 1024, DurationSeconds: 60 })).status === 413);
    const oInvalid = await createUpload(sAna, { Conversation_ID: GERAL, Kind: 'Audio', MimeType: 'audio/ogg', FileName: 'falso.ogg', Size: 10, DurationSeconds: 2 });
    check('assinatura de audio invalida = 400', (await raw('PUT', `/service/Chat/Uploads(${oInvalid.body.ID})/Content`, sAna, Buffer.from('NOPE000000'), { 'Content-Type': 'audio/ogg' })).status === 400);
    const oM4a = await createUpload(sAna, { Conversation_ID: GERAL, Kind: 'Audio', MimeType: 'audio/x-m4a', FileName: 'nota.m4a', Size: 20, DurationSeconds: 2 });
    check('audio/x-m4a normalizado para audio/mp4', oM4a.body.MimeType === 'audio/mp4', oM4a.body);
    check('miniatura em audio = 400', (await raw('PUT', `/service/Chat/Uploads(${oM4a.body.ID})/Thumbnail`, sAna, Buffer.from('x'), { 'Content-Type': 'image/jpeg' })).status === 400);
}

async function viewOnceChecks(sDavi, sAna, sJoao, oAnaWs) {
    const sOgg = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(64, 3)]);
    const sAnaMt = await mediaTokenOf('ana@resenha.dev');
    const sJoaoMt = await mediaTokenOf('joao');
    const sDaviMt = await mediaTokenOf('davi');
    const oDaviWs = await connect(sDavi);
    const oSecret = await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Segredo', MemberIds: [ANA, JOAO] });
    const sSecretId = oSecret.body.ID;

    const oUpload = await createUpload(sDavi, { Conversation_ID: sSecretId, Kind: 'Audio', MimeType: 'audio/ogg', FileName: 'segredo.ogg', Size: sOgg.length, DurationSeconds: 3 });
    await raw('PUT', `/service/Chat/Uploads(${oUpload.body.ID})/Content`, sDavi, sOgg, { 'Content-Type': 'audio/ogg' });
    const oView = await sendUpload(sDavi, { Conversation_ID: sSecretId, Upload_ID: oUpload.body.ID, IsViewOnce: true });
    check('view-once de audio enviado com IsViewOnce', oView.status < 300 && oView.body.IsViewOnce === true, oView);
    const sAttachmentId = await attachmentIdOf(sDavi, oView.body.ID);
    const oMeta = await http('GET', `/service/Chat/Attachments(${sAttachmentId})?$select=FileName,DurationSeconds`, sAna);
    check('view-once: anexo sem FileName e com duracao', oMeta.body.FileName === null && oMeta.body.DurationSeconds === 3, oMeta.body);

    check('view-once: remetente GET = 403', (await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Content?mt=${sDaviMt}`)).status === 403);
    check('view-once: remetente GET pela navegacao Messages(id)/Attachment/Content = 403', (await raw('GET', `/service/Chat/Messages(${oView.body.ID})/Attachment/Content?mt=${sDaviMt}`)).status === 403);
    check('view-once: HEAD com Bearer = 405', (await raw('HEAD', `/service/Chat/Attachments(${sAttachmentId})/Content`, sAna)).status === 405);
    check('view-once: download=1 = 403', (await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Content?mt=${sAnaMt}&download=1`)).status === 403);
    check('view-once: thumbnail = 404', (await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Thumbnail?mt=${sAnaMt}`)).status === 404);
    const oAna = await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Content?mt=${sAnaMt}`);
    check('view-once: ana GET = 200 audio/ogg no-store', oAna.status === 200 && oAna.headers.get('content-type') === 'audio/ogg' && oAna.headers.get('cache-control') === 'no-store' && oAna.buffer.equals(sOgg), oAna.status);
    check('view-once: ana de novo = 410', (await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Content?mt=${sAnaMt}`)).status === 410);
    check('view-once: navegacao Messages(id)/Attachment/Content de quem ja abriu = 410', (await raw('GET', `/service/Chat/Messages(${oView.body.ID})/Attachment/Content?mt=${sAnaMt}`)).status === 410);

    const oMidAna = await http('GET', `/service/Chat/Messages?$filter=ID eq ${oView.body.ID}`, sAna);
    check('view-once: ana ViewedByMe true e ViewCount null', oMidAna.body.value[0].ViewedByMe === true && oMidAna.body.value[0].ViewCount === null && oMidAna.body.value[0].IsExpired === false, oMidAna.body);
    const oMidDavi = await http('GET', `/service/Chat/Messages(${oView.body.ID})?$select=ID,ViewedByMe,ViewCount,IsExpired`, sDavi);
    check('view-once: remetente ViewCount 1 com $select antes de joao', oMidDavi.body.ViewCount === 1 && oMidDavi.body.ViewedByMe === true, oMidDavi.body);

    const oJoao = await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Content?mt=${sJoaoMt}`);
    check('view-once: ultimo destinatario (joao) GET = 200', oJoao.status === 200, oJoao.status);
    await wait(400);
    check('view-once: apos todos abrirem, GET de joao = 410', (await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Content?mt=${sJoaoMt}`)).status === 410);
    check('view-once: conteudo apagado, GET de ana = 410', (await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Content?mt=${sAnaMt}`)).status === 410);
    const oDone = await http('GET', `/service/Chat/Messages?$filter=ID eq ${oView.body.ID}`, sDavi);
    check('view-once: remetente ViewCount 2 e IsExpired true', oDone.body.value[0].ViewCount === 2 && oDone.body.value[0].IsExpired === true, oDone.body);

    const oInvalidText = await sendUpload(sDavi, { Conversation_ID: sSecretId, Upload_ID: oUpload.body.ID, Text: 'legenda', IsViewOnce: true });
    check('view-once com legenda = 400', oInvalidText.status === 400, oInvalidText);
    const oFile = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'File', MimeType: 'application/pdf', FileName: 'vo.pdf', Size: 10 });
    await raw('PUT', `/service/Chat/Uploads(${oFile.body.ID})/Content`, sDavi, Buffer.from('%PDF-1.4 vo'), { 'Content-Type': 'application/pdf' });
    check('view-once com File = 400', (await sendUpload(sDavi, { Conversation_ID: GERAL, Upload_ID: oFile.body.ID, IsViewOnce: true })).status === 400);

    await wait(300);
    const oViewed = oDaviWs.events.filter((o) => o.type === 'message.viewed' && o.payload.MessageId === oView.body.ID);
    check('remetente recebe message.viewed por visualizacao', oViewed.length === 2 && oViewed[0].payload.ConversationId === sSecretId && !!oViewed[0].payload.UserId, oDaviWs.events);
    check('ana nao recebe message.viewed', !oAnaWs.events.some((o) => o.type === 'message.viewed'), oAnaWs.events);
    oDaviWs.socket.close();
}

const sendMessage = (sToken, Body) => http('POST', '/service/Chat/SendMessage', sToken, Body);

const editMessage = (sToken, Body) => http('POST', '/service/Chat/EditMessage', sToken, Body);

const messageOf = (oResult) => oResult.body.value?.[0];

async function editTextChecks(sDavi, sAna, sMessageId) {
    const oBefore = await http('GET', `/service/Chat/Conversations(${GERAL})?$select=LastMessage,LastMessageAt`, sDavi);
    const oEdit = await editMessage(sDavi, { Message_ID: sMessageId, Text: '  Texto editado  ' });
    check('EditMessage do proprio texto = 200 com Text trim', oEdit.status === 200 && oEdit.body.Text === 'Texto editado', oEdit);

    const oState = await http('GET', `/service/Chat/Messages?$filter=ID eq ${sMessageId}&$select=ID,Text,EditedAt,CanEdit`, sDavi);
    check('EditedAt preenchido e Text gravado', !!messageOf(oState).EditedAt && messageOf(oState).Text === 'Texto editado', oState.body);
    check('CanEdit true para o remetente', messageOf(oState).CanEdit === true, oState.body);
    const oAnaView = await http('GET', `/service/Chat/Messages?$filter=ID eq ${sMessageId}&$select=ID,CanEdit`, sAna);
    check('CanEdit false para outro membro', messageOf(oAnaView)?.CanEdit === false, oAnaView.body);

    const oAfter = await http('GET', `/service/Chat/Conversations(${GERAL})?$select=LastMessage,LastMessageAt`, sDavi);
    check('prévia da ultima mensagem atualizada sem mudar LastMessageAt', oAfter.body.LastMessage === 'Texto editado' && oAfter.body.LastMessageAt === oBefore.body.LastMessageAt, oAfter.body);

    const sEditedAt = messageOf(oState).EditedAt;
    const oSame = await editMessage(sDavi, { Message_ID: sMessageId, Text: 'Texto editado' });
    const oSameState = await http('GET', `/service/Chat/Messages?$filter=ID eq ${sMessageId}&$select=ID,EditedAt`, sDavi);
    check('mesmo texto = 200 sem alterar EditedAt', oSame.status === 200 && messageOf(oSameState).EditedAt === sEditedAt, oSame);

    check('outro membro editar = 403', (await editMessage(sAna, { Message_ID: sMessageId, Text: 'invasao' })).status === 403);
    check('texto vazio em mensagem de texto = 400', (await editMessage(sDavi, { Message_ID: sMessageId, Text: '   ' })).status === 400);
}

async function editMediaAndLimitChecks(sDavi) {
    const sPng = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#c33' } }).png().toBuffer();
    const sOgg = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(64, 4)]);

    const oImage = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Image', MimeType: 'image/png', FileName: 'legenda.png', Size: sPng.length });
    await raw('PUT', `/service/Chat/Uploads(${oImage.body.ID})/Content`, sDavi, sPng, { 'Content-Type': 'image/png' });
    const oPhoto = await sendMessage(sDavi, { Conversation_ID: GERAL, Text: 'Legenda antiga', Upload_ID: oImage.body.ID });
    const oPhotoEdit = await editMessage(sDavi, { Message_ID: oPhoto.body.ID, Text: 'Legenda nova' });
    check('legenda de foto editavel = 200', oPhotoEdit.status === 200 && oPhotoEdit.body.Text === 'Legenda nova', oPhotoEdit);
    const oPhotoState = await http('GET', `/service/Chat/Messages?$filter=ID eq ${oPhoto.body.ID}&$select=ID,CanEdit`, sDavi);
    check('CanEdit true na foto do remetente', messageOf(oPhotoState).CanEdit === true, oPhotoState.body);

    const oAudioUpload = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Audio', MimeType: 'audio/ogg', FileName: 'editar.ogg', Size: sOgg.length, DurationSeconds: 2 });
    await raw('PUT', `/service/Chat/Uploads(${oAudioUpload.body.ID})/Content`, sDavi, sOgg, { 'Content-Type': 'audio/ogg' });
    const oAudio = await sendMessage(sDavi, { Conversation_ID: GERAL, Upload_ID: oAudioUpload.body.ID });
    check('audio nao editavel = 400', (await editMessage(sDavi, { Message_ID: oAudio.body.ID, Text: 'x' })).status === 400);

    const oViewUpload = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Audio', MimeType: 'audio/ogg', FileName: 'vo-editar.ogg', Size: sOgg.length, DurationSeconds: 2 });
    await raw('PUT', `/service/Chat/Uploads(${oViewUpload.body.ID})/Content`, sDavi, sOgg, { 'Content-Type': 'audio/ogg' });
    const oView = await sendMessage(sDavi, { Conversation_ID: GERAL, Upload_ID: oViewUpload.body.ID, IsViewOnce: true });
    check('visualizacao unica nao editavel = 400', (await editMessage(sDavi, { Message_ID: oView.body.ID, Text: 'x' })).status === 400);

    const oExpired = await editMessage(sDavi, { Message_ID: 'b0000000-0000-4000-8000-000000000001', Text: 'tarde demais' });
    check('mensagem com mais de 15 min = 400 editExpired', oExpired.status === 400 && JSON.stringify(oExpired.body).includes('15'), oExpired.body);
}

async function replyChecks(sDavi, sAna, sGeralMessageId) {
    const oProject = await sendMessage(sDavi, { Conversation_ID: PROJETO, Text: 'Mensagem do projeto' });
    check('responder mensagem de outra conversa = 400', (await sendMessage(sDavi, { Conversation_ID: GERAL, Text: 'resposta', ReplyTo_ID: oProject.body.ID })).status === 400, oProject.body);

    const oReplyGroup = await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Respostas', MemberIds: [ANA] });
    const sReplyGroupId = oReplyGroup.body.ID;
    const oGroupMessages = await http('GET', `/service/Chat/Messages?$filter=Conversation_ID eq ${sReplyGroupId}&$orderby=createdAt`, sDavi);
    const sSystemId = messageOf(oGroupMessages).ID;
    check('mensagem de sistema nao editavel (403 sem remetente)', (await editMessage(sDavi, { Message_ID: sSystemId, Text: 'x' })).status === 403);
    const oSystemState = await http('GET', `/service/Chat/Messages?$filter=ID eq ${sSystemId}&$select=ID,CanEdit`, sDavi);
    check('CanEdit false na mensagem de sistema', messageOf(oSystemState).CanEdit === false, oSystemState.body);
    check('responder mensagem de sistema = 400', (await sendMessage(sDavi, { Conversation_ID: sReplyGroupId, Text: 'oi', ReplyTo_ID: sSystemId })).status === 400);

    const oReply = await sendMessage(sAna, { Conversation_ID: GERAL, Text: 'Respondendo', ReplyTo_ID: sGeralMessageId });
    check('responder mensagem da propria conversa = 2xx', oReply.status < 300 && oReply.body.ReplyTo_ID === sGeralMessageId, oReply.body);
    const oExpand = await http('GET', `/service/Chat/Messages?$filter=ID eq ${oReply.body.ID}&$select=ID,Text,CanEdit&$expand=ReplyTo($select=ID,Kind,Text,DeletedAt,IsViewOnce;$expand=Sender($select=ID,DisplayName),Attachment($select=Kind,FileName))`, sAna);
    const oQuoted = messageOf(oExpand)?.ReplyTo;
    check('ReplyTo expandido traz texto e remetente sem e-mail', oExpand.status === 200 && oQuoted?.ID === sGeralMessageId && oQuoted.Sender?.DisplayName && !('Email' in oQuoted.Sender), oExpand.body);
    check('virtual CanEdit presente com ReplyTo expandido (autora = ana)', messageOf(oExpand).CanEdit === true, oExpand.body);

    return sReplyGroupId;
}

async function editEventChecks(sDavi, sAna, sJoao, sMessageId, sGroupId) {
    const oDaviWs = await connect(sDavi);
    const oAnaWs = await connect(sAna);
    const oJoaoWs = await connect(sJoao);
    const oGroupMessage = await sendMessage(sDavi, { Conversation_ID: sGroupId, Text: 'Texto do grupo' });
    await wait(300);

    const oEdit = await editMessage(sDavi, { Message_ID: sMessageId, Text: 'Texto para WS' });
    const oGroupEdit = await editMessage(sDavi, { Message_ID: oGroupMessage.body.ID, Text: 'Texto do grupo editado' });
    await wait(400);

    const aUpdated = (oWs, sId) => oWs.events.filter((o) => o.type === 'message.updated' && o.payload.MessageId === sId);
    check('edicao gera uma vez message.updated para o autor (outras abas)', oEdit.status === 200 && aUpdated(oDaviWs, sMessageId).length === 1, oDaviWs.events);
    check('message.updated chega ao outro membro', aUpdated(oAnaWs, sMessageId).length === 1 && aUpdated(oJoaoWs, sMessageId).length === 1, oAnaWs.events);
    check('message.updated so traz IDs', aUpdated(oAnaWs, sMessageId)[0]?.payload.ConversationId === GERAL && !('Text' in aUpdated(oAnaWs, sMessageId)[0].payload), aUpdated(oAnaWs, sMessageId));

    const oSameText = await editMessage(sDavi, { Message_ID: sMessageId, Text: 'Texto para WS' });
    await wait(300);
    check('mesmo texto = 200 e nao publica message.updated', oSameText.status === 200 && aUpdated(oAnaWs, sMessageId).length === 1, oAnaWs.events);

    check('grupo: membro recebe message.updated', aUpdated(oAnaWs, oGroupMessage.body.ID).length === 1 && oGroupEdit.status === 200, oAnaWs.events);
    check('grupo: nao membro nao recebe message.updated', aUpdated(oJoaoWs, oGroupMessage.body.ID).length === 0, oJoaoWs.events);

    oDaviWs.socket.close();
    oAnaWs.socket.close();
    oJoaoWs.socket.close();
}

async function textLimitChecks(sDavi, sJoao) {
    const oLong = await sendMessage(sDavi, { Conversation_ID: GERAL, Text: 'a'.repeat(4001) });
    check('envio com 4001 caracteres = 400', oLong.status === 400, oLong.body);
    const oShort = await sendMessage(sDavi, { Conversation_ID: GERAL, Text: 'texto curto' });
    check('edicao com 4001 caracteres = 400', (await editMessage(sDavi, { Message_ID: oShort.body.ID, Text: 'a'.repeat(4001) })).status === 400);
    check('texto so com zero-width (U+200B) = 400', (await sendMessage(sDavi, { Conversation_ID: GERAL, Text: '​​' })).status === 400);
    check('edicao so com controles invisiveis = 400', (await editMessage(sDavi, { Message_ID: oShort.body.ID, Text: '​\u0007 ' })).status === 400);
    const oProjectSecret = await sendMessage(sDavi, { Conversation_ID: PROJETO, Text: 'Segredo do projeto' });
    check('nao membro editando = 404', (await editMessage(sJoao, { Message_ID: oProjectSecret.body.ID, Text: 'x' })).status === 404);
    check('ReplyTo_ID inexistente = 400', (await sendMessage(sDavi, { Conversation_ID: GERAL, Text: 'resposta', ReplyTo_ID: '00000000-0000-4000-8000-0000000000ff' })).status === 400);
}

async function viewOnceReplyChecks(sDavi, sAna) {
    const sOgg = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(64, 5)]);
    const oUpload = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Audio', MimeType: 'audio/ogg', FileName: 'resposta-vo.ogg', Size: sOgg.length, DurationSeconds: 2 });
    await raw('PUT', `/service/Chat/Uploads(${oUpload.body.ID})/Content`, sDavi, sOgg, { 'Content-Type': 'audio/ogg' });
    const oView = await sendMessage(sDavi, { Conversation_ID: GERAL, Upload_ID: oUpload.body.ID, IsViewOnce: true });
    const oReply = await sendMessage(sAna, { Conversation_ID: GERAL, Text: 'Respondo a visualizacao', ReplyTo_ID: oView.body.ID });
    check('responder visualizacao unica = 2xx', oReply.status < 300, oReply.body);
    const oExpand = await http('GET', `/service/Chat/Messages?$filter=ID eq ${oReply.body.ID}&$select=ID&$expand=ReplyTo($select=ID,Kind,Text,DeletedAt,IsViewOnce)`, sAna);
    const oQuoted = messageOf(oExpand)?.ReplyTo;
    check('ReplyTo de visualizacao unica sem Text', oQuoted?.ID === oView.body.ID && oQuoted.IsViewOnce === true && oQuoted.Text === null, oExpand.body);
}

async function adminOnlyChannelChecks(sDavi, sAna) {
    const oChannel = await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'So admins', MemberIds: [ANA] });
    const sChannelId = oChannel.body.ID;
    const oAnaPost = await sendMessage(sAna, { Conversation_ID: sChannelId, Text: 'mensagem da ana' });
    const oDaviPost = await sendMessage(sDavi, { Conversation_ID: sChannelId, Text: 'mensagem do dono' });
    const oRestrict = await http('PATCH', `/service/Chat/Conversations(${sChannelId})`, sDavi, { OnlyAdminsCanPost: true });
    check('dono restringe a conversa a admins (<300)', oRestrict.status < 300, oRestrict.body);
    check('membro comum nao edita no canal so-admins (403)', (await editMessage(sAna, { Message_ID: oAnaPost.body.ID, Text: 'editada' })).status === 403);
    check('dono edita no canal so-admins (200)', (await editMessage(sDavi, { Message_ID: oDaviPost.body.ID, Text: 'mensagem do dono editada' })).status === 200);
}

async function editChecks(sDavi, sAna, sJoao) {
    const oSent = await sendMessage(sDavi, { Conversation_ID: GERAL, Text: 'Texto para editar' });
    await editTextChecks(sDavi, sAna, oSent.body.ID);
    await editMediaAndLimitChecks(sDavi);
    const sGroupId = await replyChecks(sDavi, sAna, oSent.body.ID);
    await editEventChecks(sDavi, sAna, sJoao, oSent.body.ID, sGroupId);
    await textLimitChecks(sDavi, sJoao);
    await viewOnceReplyChecks(sDavi, sAna);
    await adminOnlyChannelChecks(sDavi, sAna);
}

const deleteMessage = (sToken, sMessageId) => http('POST', '/service/Chat/DeleteMessage', sToken, { Message_ID: sMessageId });

const forwardMessage = (sToken, Body) => http('POST', '/service/Chat/ForwardMessage', sToken, Body);

const rowOf = async (sToken, sMessageId, sSelect) => messageOf(await http('GET', `/service/Chat/Messages?$filter=ID eq ${sMessageId}&$select=${sSelect}`, sToken));

const forwardedCount = async (sToken, sConversationId) => (await http('GET', `/service/Chat/Messages?$filter=Conversation_ID eq ${sConversationId} and IsForwarded eq true&$select=ID`, sToken)).body.value.length;

async function deleteChecks(sDavi, sAna, sJoao) {

    const oWs = await connect(sAna);
    const sGroupId = (await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Moderacao', MemberIds: [ANA] })).body.ID;
    const sDirectId = (await http('POST', '/service/Chat/StartDirect', sDavi, { User_ID: ANA })).body.ID;

    const oOwn = await sendMessage(sDavi, { Conversation_ID: GERAL, Text: 'Apagar eu mesmo' });
    const oDeleted = await deleteMessage(sDavi, oOwn.body.ID);
    check('DeleteMessage do proprio = 200 com Text null e DeletedAt', oDeleted.status === 200 && oDeleted.body.Text === null && !!oDeleted.body.DeletedAt, oDeleted);
    const oState = await rowOf(sDavi, oOwn.body.ID, 'ID,Text,DeletedAt,CanDelete');
    check('apagada: Text null, DeletedAt e CanDelete false', oState.Text === null && !!oState.DeletedAt && oState.CanDelete === false, oState);
    check('apagar de novo = 200 (idempotente)', (await deleteMessage(sDavi, oOwn.body.ID)).status === 200);

    const oOther = await sendMessage(sDavi, { Conversation_ID: GERAL, Text: 'Ana nao apaga' });
    check('membro comum nao apaga mensagem alheia = 403', (await deleteMessage(sAna, oOther.body.ID)).status === 403);
    check('CanDelete false para membro comum na mensagem alheia', (await rowOf(sAna, oOther.body.ID, 'ID,CanDelete')).CanDelete === false);
    check('CanDelete true para o remetente na propria mensagem', (await rowOf(sDavi, oOther.body.ID, 'ID,CanDelete')).CanDelete === true);

    const oAnaInGroup = await sendMessage(sAna, { Conversation_ID: sGroupId, Text: 'Mensagem da ana no grupo' });
    check('dono de grupo apaga a mensagem de outro membro = 200', (await deleteMessage(sDavi, oAnaInGroup.body.ID)).status === 200);
    const oDaviInGroup = await sendMessage(sDavi, { Conversation_ID: sGroupId, Text: 'Mensagem do dono' });
    check('membro comum nao apaga mensagem do dono no grupo = 403', (await deleteMessage(sAna, oDaviInGroup.body.ID)).status === 403);

    const oDirectMsg = await sendMessage(sDavi, { Conversation_ID: sDirectId, Text: 'Direct do davi' });
    check('Direct: o outro nao apaga = 403', (await deleteMessage(sAna, oDirectMsg.body.ID)).status === 403);

    const sSystemId = messageOf(await http('GET', `/service/Chat/Messages?$filter=Conversation_ID eq ${sGroupId}&$orderby=createdAt`, sDavi))?.ID;
    check('apagar mensagem de sistema = 400', (await deleteMessage(sDavi, sSystemId)).status === 400);

    const oProjectMsg = await sendMessage(sDavi, { Conversation_ID: PROJETO, Text: 'Segredo para apagar' });
    check('nao membro apagar = 404', (await deleteMessage(sJoao, oProjectMsg.body.ID)).status === 404);

    await mediaDeleteChecks(sDavi);
    await replyDeleteChecks(sDavi, sAna);

    const oLast = await sendMessage(sDavi, { Conversation_ID: GERAL, Text: 'Ultima a apagar' });
    const oBeforePreview = await http('GET', `/service/Chat/Conversations(${GERAL})?$select=LastMessageAt`, sDavi);
    await deleteMessage(sDavi, oLast.body.ID);
    const oAfterPreview = await fetch(`http://${HOST}/service/Chat/Conversations(${GERAL})?$select=LastMessage,LastMessageAt`, { headers: { Authorization: `Bearer ${sDavi}`, 'Accept-Language': 'pt-BR' } }).then((oResponse) => oResponse.json());
    check('apagar a ultima atualiza a previa sem mudar LastMessageAt', oAfterPreview.LastMessage === '🚫 Mensagem apagada' && oAfterPreview.LastMessageAt === oBeforePreview.body.LastMessageAt, oAfterPreview);

    await wait(400);
    const oEvent = oWs.events.find((o) => o.type === 'message.deleted' && o.payload.MessageId === oLast.body.ID);
    check('WS message.deleted chega ao outro membro sem texto', oEvent?.payload.ConversationId === GERAL && !('Text' in oEvent.payload), oWs.events);
    check('WS message.deleted chega a membro do grupo', oWs.events.some((o) => o.type === 'message.deleted' && o.payload.MessageId === oAnaInGroup.body.ID), oWs.events);
    oWs.socket.close();

    return { sGroupId, sSystemId, sDeletedId: oOwn.body.ID };

}


async function mediaDeleteChecks(sDavi) {

    const sPng = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#a52' } }).png().toBuffer();
    const oImage = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Image', MimeType: 'image/png', FileName: 'apagar.png', Size: sPng.length });
    await raw('PUT', `/service/Chat/Uploads(${oImage.body.ID})/Content`, sDavi, sPng, { 'Content-Type': 'image/png' });
    const oPhoto = await sendMessage(sDavi, { Conversation_ID: GERAL, Upload_ID: oImage.body.ID });
    const sAttachmentId = messageOf(await http('GET', `/service/Chat/Messages?$filter=ID eq ${oPhoto.body.ID}&$expand=Attachment`, sDavi))?.Attachment?.ID;
    const sMt = await mediaTokenOf('davi');

    check('foto antes de apagar = 200', (await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Content?mt=${sMt}`)).status === 200);
    await deleteMessage(sDavi, oPhoto.body.ID);
    const oContent = await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Content?mt=${sMt}`);
    check('Content de mensagem apagada = 410 (sem bytes)', oContent.status === 410 && oContent.buffer.length < 200, oContent.status);
    check('Thumbnail de mensagem apagada = 410', (await raw('GET', `/service/Chat/Attachments(${sAttachmentId})/Thumbnail?mt=${sMt}`)).status === 410);
    const oMetadata = await http('GET', `/service/Chat/Messages?$filter=ID eq ${oPhoto.body.ID}&$select=ID,Text,DeletedAt,CanDelete`, sDavi);
    check('apagada com anexo: Text null e CanDelete false', messageOf(oMetadata).Text === null && messageOf(oMetadata).CanDelete === false, oMetadata.body);

}


async function replyDeleteChecks(sDavi, sAna) {

    const oTarget = await sendMessage(sDavi, { Conversation_ID: GERAL, Text: 'Mensagem citada' });
    const oQuote = await sendMessage(sAna, { Conversation_ID: GERAL, Text: 'Respondo a citada', ReplyTo_ID: oTarget.body.ID });
    await deleteMessage(sDavi, oTarget.body.ID);
    const oQuoteRead = await http('GET', `/service/Chat/Messages?$filter=ID eq ${oQuote.body.ID}&$select=ID&$expand=ReplyTo($select=ID,Text,DeletedAt)`, sAna);
    const oQuoted = messageOf(oQuoteRead)?.ReplyTo;
    check('ReplyTo de mensagem apagada: Text null e DeletedAt', oQuoted?.Text === null && !!oQuoted?.DeletedAt, oQuoteRead.body);
    check('responder a mensagem apagada = 400', (await sendMessage(sAna, { Conversation_ID: GERAL, Text: 'x', ReplyTo_ID: oTarget.body.ID })).status === 400);

}


async function forwardChecks(sDavi, sAna, sJoao, { sGroupId, sSystemId, sDeletedId }) {

    const sPng = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#15a' } }).png().toBuffer();
    const sOgg = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(64, 6)]);

    const oText = await sendMessage(sDavi, { Conversation_ID: GERAL, Text: 'Texto a encaminhar' });
    const oFwdText = await forwardMessage(sDavi, { Message_ID: oText.body.ID, ConversationIds: [GERAL, sGroupId] });
    check('encaminhar texto para 2 conversas = 200 com 2', oFwdText.status === 200 && oFwdText.body.value === 2, oFwdText.body);
    const oCopyRow = await http('GET', `/service/Chat/Messages?$filter=Conversation_ID eq ${sGroupId} and IsForwarded eq true&$select=ID,Text,IsForwarded`, sDavi);
    check('copia de texto marcada como encaminhada', messageOf(oCopyRow)?.Text === 'Texto a encaminhar' && messageOf(oCopyRow)?.IsForwarded === true, oCopyRow.body);
    const oGroupPreview = await http('GET', `/service/Chat/Conversations(${sGroupId})?$select=LastMessage`, sDavi);
    check('previa do grupo atualizada pelo encaminhamento', oGroupPreview.body.LastMessage === 'Texto a encaminhar', oGroupPreview.body);

    const oPhoto = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Image', MimeType: 'image/png', FileName: 'encaminhar.png', Size: sPng.length });
    await raw('PUT', `/service/Chat/Uploads(${oPhoto.body.ID})/Content`, sDavi, sPng, { 'Content-Type': 'image/png' });
    const oPhotoMsg = await sendMessage(sDavi, { Conversation_ID: GERAL, Upload_ID: oPhoto.body.ID });
    const oFwdPhoto = await forwardMessage(sDavi, { Message_ID: oPhotoMsg.body.ID, ConversationIds: [sGroupId] });
    check('encaminhar foto = 200 com 1', oFwdPhoto.status === 200 && oFwdPhoto.body.value === 1, oFwdPhoto.body);
    const oPhotoCopies = await http('GET', `/service/Chat/Messages?$filter=Conversation_ID eq ${sGroupId} and IsForwarded eq true&$expand=Attachment`, sDavi);
    const oCopy = oPhotoCopies.body.value.find((oRow) => oRow.Kind === 'Image');
    const sMt = await mediaTokenOf('davi');
    const sOriginalAttachmentId = messageOf(await http('GET', `/service/Chat/Messages?$filter=ID eq ${oPhotoMsg.body.ID}&$expand=Attachment`, sDavi))?.Attachment?.ID;
    const oOriginal = await raw('GET', `/service/Chat/Attachments(${sOriginalAttachmentId})/Content?mt=${sMt}`);
    const oCopyContent = await raw('GET', `/service/Chat/Attachments(${oCopy?.Attachment?.ID})/Content?mt=${sMt}`);
    check('Content da copia encaminhada = 200 com o mesmo tamanho', oCopyContent.status === 200 && oCopyContent.buffer.length > 0 && oCopyContent.buffer.length === oOriginal.buffer.length, oCopyContent.status);

    const aSix = ['00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-0000000000a5', '00000000-0000-4000-8000-0000000000a6'];
    check('6 destinos = 400', (await forwardMessage(sDavi, { Message_ID: oText.body.ID, ConversationIds: aSix })).status === 400);
    check('0 destinos = 400', (await forwardMessage(sDavi, { Message_ID: oText.body.ID, ConversationIds: [] })).status === 400);

    const sOnlyAdmins = (await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Encaminhar so admins', MemberIds: [ANA] })).body.ID;
    await http('PATCH', `/service/Chat/Conversations(${sOnlyAdmins})`, sDavi, { OnlyAdminsCanPost: true });
    const oAnaText = await sendMessage(sAna, { Conversation_ID: GERAL, Text: 'Ana encaminha' });
    const iBefore = await forwardedCount(sDavi, GERAL);
    const oBlocked = await forwardMessage(sAna, { Message_ID: oAnaText.body.ID, ConversationIds: [GERAL, sOnlyAdmins] });
    check('destino so-admins para membro comum = 403', oBlocked.status === 403, oBlocked.body);
    check('recusa tudo: nada criado no Geral', (await forwardedCount(sDavi, GERAL)) === iBefore);

    const oVoUpload = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Audio', MimeType: 'audio/ogg', FileName: 'encaminhar-vo.ogg', Size: sOgg.length, DurationSeconds: 2 });
    await raw('PUT', `/service/Chat/Uploads(${oVoUpload.body.ID})/Content`, sDavi, sOgg, { 'Content-Type': 'audio/ogg' });
    const oVo = await sendMessage(sDavi, { Conversation_ID: GERAL, Upload_ID: oVoUpload.body.ID, IsViewOnce: true });
    check('visualizacao unica nao encaminha = 400', (await forwardMessage(sDavi, { Message_ID: oVo.body.ID, ConversationIds: [sGroupId] })).status === 400);
    check('mensagem apagada nao encaminha = 400', (await forwardMessage(sDavi, { Message_ID: sDeletedId, ConversationIds: [sGroupId] })).status === 400);
    check('mensagem de sistema nao encaminha = 400', (await forwardMessage(sDavi, { Message_ID: sSystemId, ConversationIds: [sGroupId] })).status === 400);
    const oProjectMsg = await sendMessage(sDavi, { Conversation_ID: PROJETO, Text: 'Projeto para encaminhar' });
    check('nao membro da origem encaminha = 404', (await forwardMessage(sJoao, { Message_ID: oProjectMsg.body.ID, ConversationIds: [GERAL] })).status === 404);

}

async function videoForwardChecks(sDavi, sGroupId) {

    const sMp4 = Buffer.concat([Buffer.from([0, 0, 0, 16]), Buffer.from('ftypisom'), Buffer.alloc(64, 7)]);
    const sJpeg = await sharp({ create: { width: 160, height: 90, channels: 3, background: '#c63' } }).jpeg().toBuffer();
    const oVideo = await createUpload(sDavi, { Conversation_ID: GERAL, Kind: 'Video', MimeType: 'video/mp4', FileName: 'clip.mp4', Size: sMp4.length, DurationSeconds: 3, Width: 160, Height: 90 });
    await raw('PUT', `/service/Chat/Uploads(${oVideo.body.ID})/Content`, sDavi, sMp4, { 'Content-Type': 'video/mp4' });
    const oThumbPut = await raw('PUT', `/service/Chat/Uploads(${oVideo.body.ID})/Thumbnail`, sDavi, sJpeg, { 'Content-Type': 'image/jpeg' });
    check('miniatura do video gravada (204)', oThumbPut.status === 204, oThumbPut.status);
    const oVideoMsg = await sendMessage(sDavi, { Conversation_ID: GERAL, Upload_ID: oVideo.body.ID });
    const oFwd = await forwardMessage(sDavi, { Message_ID: oVideoMsg.body.ID, ConversationIds: [sGroupId] });
    check('encaminhar video = 200 com 1', oFwd.status === 200 && oFwd.body.value === 1, oFwd.body);

    const sMt = await mediaTokenOf('davi');
    const oCopies = await http('GET', `/service/Chat/Messages?$filter=Conversation_ID eq ${sGroupId} and IsForwarded eq true&$expand=Attachment`, sDavi);
    const oCopy = oCopies.body.value.find((oRow) => oRow.Kind === 'Video');
    const sOriginalId = messageOf(await http('GET', `/service/Chat/Messages?$filter=ID eq ${oVideoMsg.body.ID}&$expand=Attachment`, sDavi))?.Attachment?.ID;
    const oOriginalThumb = await raw('GET', `/service/Chat/Attachments(${sOriginalId})/Thumbnail?mt=${sMt}`);
    const oCopyThumb = await raw('GET', `/service/Chat/Attachments(${oCopy?.Attachment?.ID})/Thumbnail?mt=${sMt}`);
    check('Thumbnail da copia do video = 200 com o mesmo tamanho', oCopyThumb.status === 200 && oCopyThumb.buffer.length > 0 && oCopyThumb.buffer.length === oOriginalThumb.buffer.length, oCopyThumb.status);

}


async function moderationChecks(sDavi, sAna, sJoao) {

    const sGroupX = (await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Grupo X', MemberIds: [ANA, JOAO] })).body.ID;
    const sGroupY = (await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Grupo Y', MemberIds: [JOAO] })).body.ID;
    check('dono promove ana a admin', (await http('POST', '/service/Chat/SetMemberRole', sDavi, { Conversation_ID: sGroupX, User_ID: ANA, Role: 'Admin' })).status < 300);

    const oJoaoMsg = await sendMessage(sJoao, { Conversation_ID: sGroupX, Text: 'Mensagem do joao' });
    check('admin nao-dono apaga mensagem de membro = 200', (await deleteMessage(sAna, oJoaoMsg.body.ID)).status === 200);
    const oYMsg = await sendMessage(sJoao, { Conversation_ID: sGroupY, Text: 'Mensagem do grupo Y' });
    check('admin do grupo X nao apaga mensagem do grupo Y = 404', (await deleteMessage(sAna, oYMsg.body.ID)).status === 404);

    check('dono rebaixa ana a Member', (await http('POST', '/service/Chat/SetMemberRole', sDavi, { Conversation_ID: sGroupX, User_ID: ANA, Role: 'Member' })).status < 300);
    const oJoaoMsg2 = await sendMessage(sJoao, { Conversation_ID: sGroupX, Text: 'Outra do joao' });
    check('rebaixada a Member nao apaga mensagem alheia = 403', (await deleteMessage(sAna, oJoaoMsg2.body.ID)).status === 403);
    check('CanDelete false para quem foi rebaixado', (await rowOf(sAna, oJoaoMsg2.body.ID, 'ID,CanDelete')).CanDelete === false);

    const sOnlyAdmins = (await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'So admins com joao', MemberIds: [JOAO] })).body.ID;
    const oOwnJoao = await sendMessage(sJoao, { Conversation_ID: sOnlyAdmins, Text: 'Propria do joao' });
    await http('PATCH', `/service/Chat/Conversations(${sOnlyAdmins})`, sDavi, { OnlyAdminsCanPost: true });
    check('membro comum apaga a propria em grupo so-admins = 200', (await deleteMessage(sJoao, oOwnJoao.body.ID)).status === 200);

}


async function forwardRateChecks(sMaria) {

    const oMsg = await sendMessage(sMaria, { Conversation_ID: GERAL, Text: 'Encaminhamento em rajada' });
    const aStatus = [];

    for (let iCall = 0; iCall < 11; iCall += 1) {
        aStatus.push((await forwardMessage(sMaria, { Message_ID: oMsg.body.ID, ConversationIds: [GERAL] })).status);
    }

    check('10 encaminhamentos no minuto passam (200)', aStatus.slice(0, 10).every((iStatus) => iStatus === 200), aStatus);
    check('11o encaminhamento no mesmo minuto = 429', aStatus[10] === 429, aStatus);

}

const reactSet = (sToken, Body) => http('POST', '/service/Chat/SetReaction', sToken, Body);

const countsOf = async (sToken, sMessageId) => (await http('GET', `/service/Chat/ReactionCounts?$filter=Message_ID eq ${sMessageId}`, sToken)).body.value;

const countOf = (aCounts, sEmoji) => aCounts.find((oCount) => oCount.Emoji === sEmoji)?.Count ?? 0;

const reactedEvents = (oWs, sMessageId) => oWs.events.filter((oEvent) => oEvent.type === 'message.reacted' && oEvent.payload.MessageId === sMessageId);

const deliveredEvents = (oWs, sConversationId) => oWs.events.filter((oEvent) => oEvent.type === 'conversation.delivered' && oEvent.payload.ConversationId === sConversationId);

const receiptsOf = (sToken, sMessageId) => http('GET', `/service/Chat/MessageReceipts(Message_ID=${sMessageId})`, sToken);

const statusOf = async (sToken, sMessageId) => messageOf(await http('GET', `/service/Chat/Messages?$filter=ID eq ${sMessageId}&$select=ID,ReceiptStatus`, sToken))?.ReceiptStatus;

async function reactionChecks(sDavi, sAna, sJoao, sMaria) {

    const oDaviWs = await connect(sDavi);
    const oAnaWs = await connect(sAna);
    const oMariaWs = await connect(sMaria);
    const sGroupId = (await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Reacoes', MemberIds: [ANA, JOAO] })).body.ID;
    const sSystemId = messageOf(await http('GET', `/service/Chat/Messages?$filter=Conversation_ID eq ${sGroupId} and Kind eq 'System'&$select=ID`, sDavi))?.ID;
    const sMessageId = (await sendMessage(sDavi, { Conversation_ID: sGroupId, Text: 'Reagir a isto' })).body.ID;

    const oFirst = await reactSet(sAna, { Message_ID: sMessageId, Emoji: '👍' });
    check('reagir 👍 = 200 com MyReaction 👍', oFirst.status === 200 && oFirst.body.MyReaction === '👍', oFirst.body);
    await wait(250);
    check('WS message.reacted chega a membros (davi e ana)', reactedEvents(oDaviWs, sMessageId).length === 1 && reactedEvents(oAnaWs, sMessageId).length === 1);
    check('WS message.reacted nao vai a quem nao e membro', reactedEvents(oMariaWs, sMessageId).length === 0);

    const iAfterAdd = reactedEvents(oDaviWs, sMessageId).length;

    await reactSet(sAna, { Message_ID: sMessageId, Emoji: '👍' });
    await wait(250);
    check('repetir a mesma reacao nao publica de novo', reactedEvents(oDaviWs, sMessageId).length === iAfterAdd);

    const oSwap = await reactSet(sAna, { Message_ID: sMessageId, Emoji: '❤️' });
    check('trocar por ❤️ substitui (MyReaction ❤️)', oSwap.body.MyReaction === '❤️', oSwap.body);
    const aAfterSwap = await countsOf(sDavi, sMessageId);
    check('troca: ❤️ = 1 e 👍 some', countOf(aAfterSwap, '❤️') === 1 && countOf(aAfterSwap, '👍') === 0, aAfterSwap);

    const oRemove = await reactSet(sAna, { Message_ID: sMessageId, Emoji: '' });
    check('emoji vazio remove a minha (MyReaction null)', oRemove.status === 200 && oRemove.body.MyReaction === null, oRemove.body);
    check('remover zera a contagem', (await countsOf(sDavi, sMessageId)).length === 0);

    await reactSet(sAna, { Message_ID: sMessageId, Emoji: '👍' });
    await reactSet(sDavi, { Message_ID: sMessageId, Emoji: '👍' });
    const aCounts = await countsOf(sDavi, sMessageId);
    check('duas pessoas no 👍 = Count 2', countOf(aCounts, '👍') === 2, aCounts);

    const oList = await http('GET', `/service/Chat/Reactions?$filter=Message_ID eq ${sMessageId}&$expand=User`, sDavi);
    check('Reactions lista quem reagiu, com nome', oList.body.value.length === 2 && oList.body.value.every((oRow) => !!oRow.User.DisplayName), oList.body);

    for (const sBad of ['ab', '👍👍', '<b>']) {
        check(`emoji invalido "${sBad}" = 400`, (await reactSet(sDavi, { Message_ID: sMessageId, Emoji: sBad })).status === 400);
    }

    check('reagir a mensagem de sistema = 400', (await reactSet(sDavi, { Message_ID: sSystemId, Emoji: '👍' })).status === 400);
    check('nao membro reage = 404', (await reactSet(sMaria, { Message_ID: sMessageId, Emoji: '👍' })).status === 404);
    check('nao membro nao le Reactions', (await http('GET', `/service/Chat/Reactions?$filter=Message_ID eq ${sMessageId}`, sMaria)).body.value.length === 0);
    check('nao membro nao le ReactionCounts', (await countsOf(sMaria, sMessageId)).length === 0);

    const sDeletedId = (await sendMessage(sDavi, { Conversation_ID: sGroupId, Text: 'Apagada com reacao' })).body.ID;

    await reactSet(sJoao, { Message_ID: sDeletedId, Emoji: '👍' });
    check('apagar mensagem com reacao = 200', (await deleteMessage(sDavi, sDeletedId)).status === 200);
    check('apagar zera ReactionCounts', (await countsOf(sDavi, sDeletedId)).length === 0);
    check('reagir a mensagem apagada = 400', (await reactSet(sAna, { Message_ID: sDeletedId, Emoji: '👍' })).status === 400);
    check('Reactions de mensagem apagada vazio', (await http('GET', `/service/Chat/Reactions?$filter=Message_ID eq ${sDeletedId}`, sJoao)).body.value.length === 0);

    const sChannelId = (await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Channel', Name: 'Canal so admins', IsPublic: false, OnlyAdminsCanPost: true, MemberIds: [ANA] })).body.ID;
    const sChannelMessageId = (await sendMessage(sDavi, { Conversation_ID: sChannelId, Text: 'So admins postam' })).body.ID;

    check('canal so-admins: membro comum reage (200)', (await reactSet(sAna, { Message_ID: sChannelMessageId, Emoji: '🔥' })).status === 200);

    const sRateId = (await sendMessage(sDavi, { Conversation_ID: GERAL, Text: 'Rajada de reacoes' })).body.ID;
    const aStatus = [];

    for (let iCall = 0; iCall < 61; iCall += 1) {
        aStatus.push((await reactSet(sMaria, { Message_ID: sRateId, Emoji: '👍' })).status);
    }

    check('61a tentativa da maria no minuto = 429 (a do nao-membro ja conta: 59 passam nesta rajada)', aStatus.indexOf(429) === 59 && aStatus.slice(0, 59).every((iStatus) => iStatus === 200), aStatus);

    oDaviWs.socket.close();
    oAnaWs.socket.close();
    oMariaWs.socket.close();

}


async function receiptChecks(sDavi, sAna, sJoao, sMaria) {

    const sMariaId = messageOf(await http('GET', "/service/Chat/People?$filter=Username eq 'maria'&$select=ID", sDavi))?.ID;
    const oAnaWs = await connect(sAna);

    await wait(300);

    const oDaviWs = await connect(sDavi);
    const oJoaoWs = await connect(sJoao);
    const sDirectId = (await http('POST', '/service/Chat/StartDirect', sDavi, { User_ID: ANA })).body.ID;

    await wait(300);

    const iDirectMark = oDaviWs.events.length;
    const sDirectMessageId = (await sendMessage(sDavi, { Conversation_ID: sDirectId, Text: 'Recibos no Direct' })).body.ID;

    await wait(400);
    check('Direct: ana com WS = Delivered', (await statusOf(sDavi, sDirectMessageId)) === 'Delivered');
    const aDirectDelivered = oDaviWs.events.slice(iDirectMark).filter((oEvent) => oEvent.type === 'conversation.delivered' && oEvent.payload.ConversationId === sDirectId);
    check('conversation.delivered so ao remetente, com UserIds [ana]', aDirectDelivered.length === 1 && aDirectDelivered[0].payload.UserIds.length === 1 && aDirectDelivered[0].payload.UserIds[0] === ANA, aDirectDelivered);

    await http('POST', '/service/Chat/MarkAsRead', sAna, { Conversation_ID: sDirectId });
    await wait(300);
    check('Direct: Read depois da leitura de ana', (await statusOf(sDavi, sDirectMessageId)) === 'Read');
    check('davi recebe conversation.read de ana', oDaviWs.events.some((oEvent) => oEvent.type === 'conversation.read' && oEvent.payload.ConversationId === sDirectId && oEvent.payload.UserId === ANA));
    check('MessageReceipts por quem nao enviou = 403', (await receiptsOf(sAna, sDirectMessageId)).status === 403);

    oAnaWs.socket.close();
    const oAnaAgain = await connect(sAna);

    await wait(300);
    check('Read nao recua ao reconectar ana', (await statusOf(sDavi, sDirectMessageId)) === 'Read');

    const sGroupId = (await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Recibos', MemberIds: [ANA, JOAO] })).body.ID;

    oJoaoWs.socket.close();
    await wait(300);

    const sGroupMessageId = (await sendMessage(sDavi, { Conversation_ID: sGroupId, Text: 'Grupo com joao offline' })).body.ID;

    await wait(400);
    check('grupo: ana online e joao offline = Sent', (await statusOf(sDavi, sGroupMessageId)) === 'Sent');

    const iGroupMark = oDaviWs.events.length;
    const oJoaoBack = await connect(sJoao);

    await wait(400);
    check('joao conecta: grupo = Delivered', (await statusOf(sDavi, sGroupMessageId)) === 'Delivered');
    check('remetente recebe conversation.delivered de joao no grupo', oDaviWs.events.slice(iGroupMark).some((oEvent) => oEvent.type === 'conversation.delivered' && oEvent.payload.ConversationId === sGroupId && oEvent.payload.UserIds.includes(JOAO)));
    check('ana (membro que nao enviou) nao recebe conversation.delivered', deliveredEvents(oAnaAgain, sGroupId).length === 0);
    check('joao nao recebe conversation.delivered do proprio catch-up', deliveredEvents(oJoaoBack, sGroupId).length === 0);

    await http('POST', '/service/Chat/MarkAsRead', sAna, { Conversation_ID: sGroupId });
    await wait(250);
    check('so ana leu: grupo continua Delivered', (await statusOf(sDavi, sGroupMessageId)) === 'Delivered');
    await http('POST', '/service/Chat/MarkAsRead', sJoao, { Conversation_ID: sGroupId });
    await wait(250);
    check('todos leram: grupo = Read', (await statusOf(sDavi, sGroupMessageId)) === 'Read');

    const oGroupReceipts = await receiptsOf(sDavi, sGroupMessageId);
    check('MessageReceipts do grupo: Total 2, Read 2, 2 itens com nome', oGroupReceipts.body.Total === 2 && oGroupReceipts.body.ReadCount === 2 && oGroupReceipts.body.Items.length === 2 && oGroupReceipts.body.Items.every((oItem) => !!oItem.DisplayName && !!oItem.ReadAt), oGroupReceipts.body);
    check('nao membro (maria) = 404 em MessageReceipts', (await receiptsOf(sMaria, sGroupMessageId)).status === 404);

    await http('POST', '/service/Chat/AddMembers', sDavi, { Conversation_ID: sGroupId, UserIds: [sMariaId] });
    const oAfterJoin = await receiptsOf(sDavi, sGroupMessageId);
    check('quem entrou depois fica fora do Total (continua 2)', oAfterJoin.body.Total === 2, oAfterJoin.body);

    const sChannelId = (await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Channel', Name: 'Recibos canal', IsPublic: true, OnlyAdminsCanPost: false, MemberIds: [ANA] })).body.ID;
    const sChannelMessageId = (await sendMessage(sDavi, { Conversation_ID: sChannelId, Text: 'Canal com contagem' })).body.ID;
    const oChannelReceipts = await receiptsOf(sDavi, sChannelMessageId);

    check('canal: so contagens (Items vazio, Total 1)', oChannelReceipts.body.Total === 1 && oChannelReceipts.body.Items.length === 0, oChannelReceipts.body);

    const sSystemId = messageOf(await http('GET', `/service/Chat/Messages?$filter=Conversation_ID eq ${sGroupId} and Kind eq 'System'&$select=ID`, sDavi))?.ID;

    check('MessageReceipts de mensagem de sistema = 400', (await receiptsOf(sDavi, sSystemId)).status === 400);

    const sGoneId = (await sendMessage(sDavi, { Conversation_ID: sGroupId, Text: 'Vai ser apagada' })).body.ID;

    await deleteMessage(sDavi, sGoneId);
    check('MessageReceipts de mensagem apagada = 400', (await receiptsOf(sDavi, sGoneId)).status === 400);

    const oMembers = await http('GET', `/service/Chat/Members?$filter=Conversation_ID eq ${sGroupId}&$top=1`, sDavi);
    check('Members nao expoe LastReadAt nem LastDeliveredAt', oMembers.body.value.length === 1 && !('LastReadAt' in oMembers.body.value[0]) && !('LastDeliveredAt' in oMembers.body.value[0]), oMembers.body);

    oDaviWs.socket.close();
    oAnaAgain.socket.close();
    oJoaoBack.socket.close();

}

const mentionsMeOf = async (sToken, sMessageId) => messageOf(await http('GET', `/service/Chat/Messages?$filter=ID eq ${sMessageId}&$select=ID,MentionsMe`, sToken))?.MentionsMe;

const unreadMentionsOf = async (sToken, sConversationId) => (await http('GET', `/service/Chat/Conversations(${sConversationId})?$select=ID,UnreadMentionCount`, sToken)).body.UnreadMentionCount;

const sendText = (sToken, sConversationId, Text) => http('POST', '/service/Chat/SendMessage', sToken, { Conversation_ID: sConversationId, Text });

async function mentionChecks(sDavi, sAna, sJoao) {
    const oGroup = await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Menções', MemberIds: [ANA, JOAO] });
    const sGroupId = oGroup.body.ID;

    const oNamed = await sendText(sDavi, sGroupId, '@ana oi');
    check('mencao nominal: ana ve MentionsMe', oNamed.status < 300 && await mentionsMeOf(sAna, oNamed.body.ID) === true, oNamed);
    check('mencao nominal: joao (nao citado) nao ve', await mentionsMeOf(sJoao, oNamed.body.ID) === false);
    check('mencao nominal: remetente nao ve', await mentionsMeOf(sDavi, oNamed.body.ID) === false);
    check('UnreadMentionCount ana = 1 apos mencao', await unreadMentionsOf(sAna, sGroupId) === 1);
    check('UnreadMentionCount do remetente = 0', await unreadMentionsOf(sDavi, sGroupId) === 0);
    await http('POST', '/service/Chat/MarkAsRead', sAna, { Conversation_ID: sGroupId });
    check('MarkAsRead zera UnreadMentionCount', await unreadMentionsOf(sAna, sGroupId) === 0);

    const oMemberAll = await sendText(sAna, sGroupId, 'oi @todos pessoal');
    check('@todos de membro comum e texto comum', oMemberAll.body.MentionsAll === false && await mentionsMeOf(sDavi, oMemberAll.body.ID) === false && await mentionsMeOf(sJoao, oMemberAll.body.ID) === false, oMemberAll.body);

    const oOwnerAll = await sendText(sDavi, sGroupId, 'atencao @todos');
    check('@todos de dono grava MentionsAll', oOwnerAll.body.MentionsAll === true, oOwnerAll.body);
    check('@todos: ana e joao veem MentionsMe', await mentionsMeOf(sAna, oOwnerAll.body.ID) === true && await mentionsMeOf(sJoao, oOwnerAll.body.ID) === true);
    check('@todos: remetente nao ve', await mentionsMeOf(sDavi, oOwnerAll.body.ID) === false);
    check('UnreadMentionCount ana conta @todos (1)', await unreadMentionsOf(sAna, sGroupId) === 1);
    check('UnreadMentionCount joao conta @todos (1)', await unreadMentionsOf(sJoao, sGroupId) === 1);

    await http('POST', '/service/Chat/SetMemberRole', sDavi, { Conversation_ID: sGroupId, User_ID: ANA, Role: 'Admin' });
    const oSecondAll = await sendText(sAna, sGroupId, 'bom dia @all');
    check('cooldown: segundo @all em 5 min vira texto comum (sem erro)', oSecondAll.status < 300 && oSecondAll.body.MentionsAll === false && await mentionsMeOf(sDavi, oSecondAll.body.ID) === false, oSecondAll.body);

    const oAdminGroup = await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Admins', MemberIds: [ANA, JOAO] });
    await http('POST', '/service/Chat/SetMemberRole', sDavi, { Conversation_ID: oAdminGroup.body.ID, User_ID: ANA, Role: 'Admin' });
    const oAdminAll = await sendText(sAna, oAdminGroup.body.ID, 'bom dia @all');
    check('admin com @all (primeiro da conversa): MentionsAll e davi ve', oAdminAll.body.MentionsAll === true && await mentionsMeOf(sDavi, oAdminAll.body.ID) === true && await mentionsMeOf(sJoao, oAdminAll.body.ID) === true, oAdminAll.body);

    const oSmall = await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Sem Joao', MemberIds: [ANA] });
    const oIgnored = await sendText(sDavi, oSmall.body.ID, '@joao oi');
    check('@usuario que nao e membro: ignorado, sem erro', oIgnored.status < 300 && await mentionsMeOf(sAna, oIgnored.body.ID) === false && await unreadMentionsOf(sAna, oSmall.body.ID) === 0, oIgnored);

    const oDirect = await http('POST', '/service/Chat/StartDirect', sDavi, { User_ID: ANA });
    const oDirectAll = await sendText(sDavi, oDirect.body.ID, '@todos sem efeito');
    check('@todos em Direct: texto comum', oDirectAll.body.MentionsAll === false && await mentionsMeOf(sAna, oDirectAll.body.ID) === false, oDirectAll.body);

    const oEdited = await sendText(sDavi, sGroupId, '@ana revisa');
    check('edicao: mencao antes da edicao', await mentionsMeOf(sAna, oEdited.body.ID) === true);
    const oEdit = await editMessage(sDavi, { Message_ID: oEdited.body.ID, Text: 'sem nada agora' });
    check('edicao removendo mencao: MentionsMe false', oEdit.status < 300 && await mentionsMeOf(sAna, oEdited.body.ID) === false, oEdit);

    const oDoomed = await sendText(sDavi, sGroupId, '@ana apagar');
    const iBeforeDelete = await unreadMentionsOf(sAna, sGroupId);
    await deleteMessage(sDavi, oDoomed.body.ID);
    check('apagar: MentionsMe false e contagem cai 1', await mentionsMeOf(sAna, oDoomed.body.ID) === false && await unreadMentionsOf(sAna, sGroupId) === iBeforeDelete - 1, { iBeforeDelete });

    const oTarget = await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Encaminhar', MemberIds: [ANA, JOAO] });
    const oMentionJoao = await sendText(sDavi, sGroupId, 'veja @joao');
    await forwardMessage(sAna, { Message_ID: oMentionJoao.body.ID, ConversationIds: [oTarget.body.ID] });
    const oCopy = messageOf(await http('GET', `/service/Chat/Messages?$filter=Conversation_ID eq ${oTarget.body.ID} and IsForwarded eq true&$select=ID,MentionsAll`, sJoao));
    check('encaminhada nao gera mencao', !!oCopy && oCopy.MentionsAll === false && await mentionsMeOf(sJoao, oCopy.ID) === false, oCopy);

    const oUrl = await sendText(sDavi, sGroupId, 'veja http://site.dev/@ana agora');
    check('URL com /@ana nao menciona', await mentionsMeOf(sAna, oUrl.body.ID) === false, oUrl.body);
    const oAccent = await sendText(sDavi, sGroupId, 'oi @anaé tudo bem');
    check('@anaé (letra colada) nao menciona ana', await mentionsMeOf(sAna, oAccent.body.ID) === false, oAccent.body);
    const oDot = await sendText(sDavi, sGroupId, 'oi @ana.');
    check('@ana. (ponto final da frase) menciona ana', await mentionsMeOf(sAna, oDot.body.ID) === true, oDot.body);

    const oDirectMention = await sendText(sDavi, oDirect.body.ID, 'oi @ana direto');
    check('mencao nominal em Direct menciona o outro', await mentionsMeOf(sAna, oDirectMention.body.ID) === true, oDirectMention.body);

    const oTodos = await http('POST', '/auth/register', null, { Email: 'todos@resenha.dev', Password: '123456', DisplayName: 'Todos', Username: 'todos' });
    check('registro com username reservado todos = 400', oTodos.status === 400, oTodos);
    const oAllUser = await http('POST', '/auth/register', null, { Email: 'all@resenha.dev', Password: '123456', DisplayName: 'All', Username: 'all' });
    check('registro com username reservado all = 400', oAllUser.status === 400, oAllUser);
    const oDotEnd = await http('POST', '/auth/register', null, { Email: 'ponto@resenha.dev', Password: '123456', DisplayName: 'Ponto', Username: 'ponto.' });
    check('registro com ponto no fim do username = 400', oDotEnd.status === 400, oDotEnd);
}

async function searchChecks(sDavi, sAna, sJoao) {
    const sTerm = `rsbusca${Date.now().toString(36)}`;
    const sDaviName = (await http('GET', '/service/Chat/Me', sDavi)).body.value[0].DisplayName;
    const sAnaName = (await http('GET', '/service/Chat/Me', sAna)).body.value[0].DisplayName;
    const oGroup = await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Buscas', MemberIds: [ANA] });
    const sGroupId = oGroup.body.ID;
    const oFirst = await sendText(sDavi, sGroupId, `primeira ${sTerm}`);
    const oDirect = await http('POST', '/service/Chat/StartDirect', sDavi, { User_ID: ANA });
    const oDirectFound = await sendText(sDavi, oDirect.body.ID, `direto ${sTerm}`);
    const oDoomed = await sendText(sDavi, sGroupId, `apagada ${sTerm}`);
    await deleteMessage(sDavi, oDoomed.body.ID);

    const sOgg = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(64, 3)]);
    const oUpload = await createUpload(sDavi, { Conversation_ID: sGroupId, Kind: 'Audio', MimeType: 'audio/ogg', FileName: 'busca.ogg', Size: sOgg.length, DurationSeconds: 3 });
    await raw('PUT', `/service/Chat/Uploads(${oUpload.body.ID})/Content`, sDavi, sOgg, { 'Content-Type': 'audio/ogg' });
    const oViewOnce = await sendUpload(sDavi, { Conversation_ID: sGroupId, Upload_ID: oUpload.body.ID, IsViewOnce: true });
    const oLast = await sendText(sDavi, sGroupId, `ultima ${sTerm}`);

    const sSearch = `/service/Chat/Messages?$filter=contains(tolower(Text),'${sTerm}') and DeletedAt eq null and Kind ne 'System'&$orderby=createdAt desc&$top=30&$expand=Sender($select=ID,DisplayName),Conversation($select=ID,Kind,Name)`;
    const oAnaSearch = await http('GET', sSearch, sAna);
    const aAnaIds = (oAnaSearch.body.value ?? []).map((oRow) => oRow.ID);
    check('busca: membro acha as mensagens (grupo e Direct)', oAnaSearch.status === 200 && aAnaIds.length === 3 && [oFirst, oDirectFound, oLast].every((oSent) => aAnaIds.includes(oSent.body.ID)), oAnaSearch.body);
    check('busca: apagada e visualizacao unica nao aparecem', !aAnaIds.includes(oDoomed.body.ID) && !aAnaIds.includes(oViewOnce.body.ID), aAnaIds);
    const oJoaoSearch = await http('GET', sSearch, sJoao);
    check('busca: nao membro nao acha', oJoaoSearch.status === 200 && oJoaoSearch.body.value.length === 0, oJoaoSearch.body);
    check('ConversationTitle do grupo', find(oAnaSearch.body.value, oFirst.body.ID)?.ConversationTitle === 'Buscas', oAnaSearch.body);
    check('ConversationTitle do Direct e o nome do outro membro', find(oAnaSearch.body.value, oDirectFound.body.ID)?.ConversationTitle === sDaviName, oAnaSearch.body);
    const oDaviSearch = await http('GET', sSearch, sDavi);
    check('ConversationTitle do Direct visto por davi e o nome de ana', find(oDaviSearch.body.value, oDirectFound.body.ID)?.ConversationTitle === sAnaName, oDaviSearch.body);

    const oNav = await http('GET', `/service/Chat/Conversations(${sGroupId})/Messages?$filter=contains(tolower(Text),'${sTerm}')&$select=ID`, sAna);
    check('busca na conversa aberta: 2 resultados', oNav.status === 200 && oNav.body.value.length === 2, oNav.body);
    const oNavJoao = await http('GET', `/service/Chat/Conversations(${sGroupId})/Messages?$filter=contains(tolower(Text),'${sTerm}')&$select=ID`, sJoao);
    check('busca na conversa alheia: vazio', oNavJoao.status >= 400 || oNavJoao.body.value.length === 0, oNavJoao);

    const oShort = await http('GET', "/service/Chat/Messages?$filter=contains(tolower(Text),'a')", sAna);
    check('termo de 1 caractere = 400 (searchTooShort)', oShort.status === 400 && oShort.body.error.message !== 'error.searchTooShort', oShort);
    const oShortNav = await http('GET', `/service/Chat/Conversations(${sGroupId})/Messages?$filter=contains(tolower(Text),'a')`, sAna);
    check('termo curto na navegacao tambem = 400', oShortNav.status === 400, oShortNav);
    const oShortFn = await http('GET', "/service/Chat/Messages?$filter=contains(tolower(Text),tolower('a'))", sAna);
    check('termo curto dentro de tolower(...) = 400 (formato do UI5)', oShortFn.status === 400, oShortFn);
    const oShortStarts = await http('GET', "/service/Chat/Messages?$filter=startswith(tolower(Text),'a')", sAna);
    check('startswith com termo curto = 400', oShortStarts.status === 400, oShortStarts);
    const oShortEnds = await http('GET', "/service/Chat/Messages?$filter=endswith(tolower(Text),'a')", sAna);
    check('endswith com termo curto = 400', oShortEnds.status === 400, oShortEnds);
    const oFreeSearch = await http('GET', `/service/Chat/Messages?$search=${sTerm}`, sAna);
    check('$search nao suportado = 400', oFreeSearch.status === 400 && oFreeSearch.body.error.message !== 'error.searchNotSupported', oFreeSearch);
    const oStartsOk = await http('GET', `/service/Chat/Messages?$filter=startswith(tolower(Text),'primeira ${sTerm}')&$select=ID`, sAna);
    check('startswith com termo valido acha a mensagem', oStartsOk.status === 200 && oStartsOk.body.value.some((oRow) => oRow.ID === oFirst.body.ID), oStartsOk.body);

    const oList = await http('GET', `/service/Chat/Conversations(${sGroupId})/Messages?$select=ID&$orderby=createdAt desc,ID desc`, sDavi);
    const aListIds = oList.body.value.map((oRow) => oRow.ID);
    const offsetOf = async (sToken, sMessageId) => (await http('GET', `/service/Chat/MessageOffset(Message_ID=${sMessageId})`, sToken)).body.value;
    check('MessageOffset da ultima = 0', await offsetOf(sDavi, aListIds[0]) === 0);
    check('MessageOffset da antiga = posicao na lista', await offsetOf(sDavi, oFirst.body.ID) === aListIds.indexOf(oFirst.body.ID) && aListIds.indexOf(oFirst.body.ID) > 0);
    check('MessageOffset de nao membro = 404', (await http('GET', `/service/Chat/MessageOffset(Message_ID=${oFirst.body.ID})`, sJoao)).status === 404);
    check('MessageOffset de id inexistente = 404', (await http('GET', '/service/Chat/MessageOffset(Message_ID=00000000-0000-4000-8000-00000000ffff)', sDavi)).status === 404);
    const aOffsets = await Promise.all(aListIds.map((sId) => offsetOf(sDavi, sId)));
    check('MessageOffset bate com a posicao em toda a lista (createdAt desc, ID desc)', aOffsets.every((iOffset, iIndex) => iOffset === iIndex), { aOffsets, aListIds });
}

const nodeHttp = require('node:http');

const pinMessage = (sToken, sMessageId) => http('POST', '/service/Chat/PinMessage', sToken, { Message_ID: sMessageId });

const unpinMessage = (sToken, sMessageId) => http('POST', '/service/Chat/UnpinMessage', sToken, { Message_ID: sMessageId });

const removePreview = (sToken, sMessageId) => http('POST', '/service/Chat/RemoveLinkPreview', sToken, { Message_ID: sMessageId });

const previewLink = (sToken, sUrl) => http('GET', `/service/Chat/PreviewLink(Url='${encodeURIComponent(sUrl)}')`, sToken);

const pinnedEvents = (oWs, sMessageId) => oWs.events.filter((oEvent) => oEvent.type === 'message.pinned' && oEvent.payload.MessageId === sMessageId);

const updatedEvents = (oWs, sMessageId) => oWs.events.filter((oEvent) => oEvent.type === 'message.updated' && oEvent.payload.MessageId === sMessageId);

async function getAs(sToken, sLocale, sPath) {

    const oResponse = await fetch(`http://${HOST}${sPath}`, {
        headers: { Authorization: `Bearer ${sToken}`, 'Accept-Language': sLocale }
    });

    return { status: oResponse.status, body: await oResponse.json() };

}

async function pinnedIdsOf(sToken, sConversationId) {

    const oResult = await getAs(sToken, 'pt-BR', `/service/Chat/Conversations(${sConversationId})/Messages?$filter=PinnedAt ne null&$orderby=PinnedAt desc&$select=ID`);

    return oResult.body.value.map((oRow) => oRow.ID);

}

async function pinChecks(sDavi, sAna) {

    const oAnaWs = await connect(sAna);
    const oSent = await sendMessage(sDavi, { Conversation_ID: PROJETO, Text: 'Mensagem para fixar' });
    const sPinned = oSent.body.ID;

    check('membro comum nao fixa no grupo (403)', (await pinMessage(sAna, sPinned)).status === 403);

    const oOwner = await pinMessage(sDavi, sPinned);

    check('dono fixa no grupo: PinnedAt e PinnedBy', oOwner.status === 200 && !!oOwner.body.PinnedAt && oOwner.body.PinnedBy_ID === DAVI, oOwner.body);
    check('fixar de novo e idempotente (200)', (await pinMessage(sDavi, sPinned)).status === 200);

    const aSystem = await getAs(sDavi, 'pt-BR', `/service/Chat/Messages?$filter=Conversation_ID eq ${PROJETO} and Kind eq 'System'&$orderby=createdAt desc&$top=1`);

    check('aviso do sistema "fixou uma mensagem"', aSystem.body.value?.[0]?.Text?.includes('fixou uma mensagem'), aSystem.body);
    check('lista de fixadas traz a mensagem', (await pinnedIdsOf(sDavi, PROJETO)).includes(sPinned));

    const oCanDavi = await getAs(sDavi, 'pt-BR', `/service/Chat/Messages?$filter=ID eq ${sPinned}&$select=ID,CanPin`);
    const oCanAna = await getAs(sAna, 'pt-BR', `/service/Chat/Messages?$filter=ID eq ${sPinned}&$select=ID,CanPin`);

    check('CanPin: dono true, membro comum false', oCanDavi.body.value[0].CanPin === true && oCanAna.body.value[0].CanPin === false, [oCanDavi.body, oCanAna.body]);

    const oSystemMessage = await getAs(sDavi, 'pt-BR', `/service/Chat/Messages?$filter=Conversation_ID eq ${PROJETO} and Kind eq 'System'&$top=1&$select=ID`);

    check('mensagem de sistema nao pode ser fixada (400)', (await pinMessage(sDavi, oSystemMessage.body.value[0].ID)).status === 400);
    check('membro comum nao desafixa no grupo (403)', (await unpinMessage(sAna, sPinned)).status === 403);

    await wait(300);
    check('WS message.pinned Pinned=true chega ao outro membro', pinnedEvents(oAnaWs, sPinned).some((oEvent) => oEvent.payload.Pinned === true), oAnaWs.events);

    const oUnpin = await unpinMessage(sDavi, sPinned);

    check('dono desafixa', oUnpin.status === 200 && !oUnpin.body.PinnedAt, oUnpin.body);
    await wait(300);
    check('WS message.pinned Pinned=false ao desafixar', pinnedEvents(oAnaWs, sPinned).some((oEvent) => oEvent.payload.Pinned === false), oAnaWs.events);
    oAnaWs.socket.close();

    await directPinChecks(sDavi, sAna);

}

async function directPinChecks(sDavi, sAna) {

    const sDirect = (await http('POST', '/service/Chat/StartDirect', sDavi, { User_ID: ANA })).body.ID;
    const aMessages = [];

    for (let iIndex = 0; iIndex < 4; iIndex += 1) {
        aMessages.push((await sendMessage(sDavi, { Conversation_ID: sDirect, Text: `Direta ${iIndex}` })).body.ID);
    }

    check('direto: davi fixa', (await pinMessage(sDavi, aMessages[0])).status === 200);
    check('direto: ana tambem fixa', (await pinMessage(sAna, aMessages[1])).status === 200);
    check('direto: terceira fixada', (await pinMessage(sDavi, aMessages[2])).status === 200);

    const oLimit = await pinMessage(sAna, aMessages[3]);

    check('4a fixada no mesmo chat = 409 (pinLimit)', oLimit.status === 409, oLimit.body);
    check('apagar a mensagem fixada desafixa', (await deleteMessage(sDavi, aMessages[0])).status === 200 && !(await rowOf(sDavi, aMessages[0], 'ID,PinnedAt')).PinnedAt);
    check('depois de desafixar pela exclusao, cabe outra', (await pinMessage(sDavi, aMessages[3])).status === 200);

    const aPinned = await pinnedIdsOf(sDavi, sDirect);

    check('lista de fixadas ordenada por PinnedAt desc', aPinned.length === 3 && aPinned[0] === aMessages[3], aPinned);
    check('fixar mensagem apagada e recusado (400)', (await pinMessage(sDavi, aMessages[0])).status === 400);

}

async function startPageServer() {

    const oHits = { page: 0, image: 0, big: 0 };
    const oPng = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#c33' } }).png().toBuffer();
    const oServer = nodeHttp.createServer((oRequest, oResponse) => {

        const sPath = oRequest.url.split('?')[0];

        if (sPath === '/page') {
            oHits.page += 1;
            oResponse.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            oResponse.end('<html><head><title>Titulo do HTML</title><meta property="og:title" content="Pagina &amp; teste"><meta property="og:description" content="Descricao do teste"><meta property="og:site_name" content="Site Teste"><meta property="og:image" content="/img.png"></head><body>x</body></html>');
            return;
        }

        if (sPath === '/img.png') {
            oHits.image += 1;
            oResponse.writeHead(200, { 'Content-Type': 'image/png' });
            oResponse.end(oPng);
            return;
        }

        if (sPath === '/redirect') {
            oResponse.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' });
            oResponse.end();
            return;
        }

        if (sPath === '/big') {
            oHits.big += 1;
            oResponse.writeHead(200, { 'Content-Type': 'text/html' });
            oResponse.end(`<html><head><meta property="og:title" content="Grande"></head><body>${'a'.repeat(600 * 1024)}</body></html>`);
            return;
        }

        oResponse.writeHead(404);
        oResponse.end();

    });

    await new Promise((resolve) => oServer.listen(0, '127.0.0.1', resolve));

    return { Server: oServer, Port: oServer.address().port, Hits: oHits };

}

async function linkPreviewChecks(sDavi, sAna, sJoao) {

    const oPage = await startPageServer();
    const sBase = `http://127.0.0.1:${oPage.Port}`;
    const oAnaWs = await connect(sAna);

    for (const sBadUrl of ['http://169.254.169.254/latest/meta-data/', 'http://[::ffff:169.254.169.254]/', 'http://10.0.0.1/', 'ftp://127.0.0.1/x', 'https://usuario:senha@exemplo.com/']) {
        const oBad = await previewLink(sDavi, sBadUrl);
        check(`PreviewLink recusa ${sBadUrl} (400 invalidLink)`, oBad.status === 400 && oBad.body.error.message.length > 0, oBad);
    }

    const oFirst = await previewLink(sDavi, `${sBase}/page`);

    check('PreviewLink: titulo, descricao, site e status Ok', oFirst.status === 200 && oFirst.body.Status === 'Ok' && oFirst.body.Title === 'Pagina & teste'
        && oFirst.body.Description === 'Descricao do teste' && oFirst.body.SiteName === 'Site Teste' && oFirst.body.HasImage === true, oFirst.body);

    const iPageHits = oPage.Hits.page;
    const oSecond = await previewLink(sDavi, `${sBase}/page`);

    check('segunda chamada vem do cache (site nao e acessado de novo)', oSecond.body.ID === oFirst.body.ID && oPage.Hits.page === iPageHits, oSecond.body);

    const oImage = await raw('GET', `/service/Chat/LinkPreviews(${oFirst.body.ID})/Image`, sDavi);

    check('imagem da previa recodificada em webp', oImage.status === 200 && oImage.buffer.subarray(0, 4).toString() === 'RIFF' && oImage.buffer.subarray(8, 12).toString() === 'WEBP', oImage.status);
    check('imagem com nosniff e cache de midia', oImage.headers.get('x-content-type-options') === 'nosniff' && oImage.headers.get('cache-control') === CACHE_HEADER, [...oImage.headers.entries()]);

    const oRedirect = await previewLink(sDavi, `${sBase}/redirect`);

    check('redirect para endereco de metadados recusado (400)', oRedirect.status === 400, oRedirect.body);

    const oBig = await previewLink(sDavi, `${sBase}/big`);

    check('HTML acima de 512 KB abortado (Failed)', oBig.status === 200 && oBig.body.Status === 'Failed', oBig.body);

    const oOther = await getAs(sJoao, 'pt-BR', `/service/Chat/LinkPreviews(${oFirst.body.ID})`);

    check('outro usuario sem mensagem nao le a previa (404)', oOther.status === 404, oOther.body);
    check('quem pediu a previa le (200)', (await getAs(sDavi, 'pt-BR', `/service/Chat/LinkPreviews(${oFirst.body.ID})`)).status === 200);
    check('ana, que nao pediu nem recebeu a mensagem, segue sem leitura (404)', (await getAs(sAna, 'pt-BR', `/service/Chat/LinkPreviews(${oFirst.body.ID})`)).status === 404);
    const oJoaoAsks = await previewLink(sJoao, `${sBase}/page`);
    check('joao pede a mesma URL: recebe a mesma previa', oJoaoAsks.status === 200 && oJoaoAsks.body.ID === oFirst.body.ID, oJoaoAsks.body);
    check('depois do pedido, joao le a previa (200)', (await getAs(sJoao, 'pt-BR', `/service/Chat/LinkPreviews(${oFirst.body.ID})`)).status === 200);
    check('depois do pedido, joao le a imagem (200)', (await raw('GET', `/service/Chat/LinkPreviews(${oFirst.body.ID})/Image`, sJoao)).status === 200);

    const sDirect = (await http('POST', '/service/Chat/StartDirect', sDavi, { User_ID: ANA })).body.ID;
    const oSent = await sendMessage(sDavi, { Conversation_ID: sDirect, Text: `Veja ${sBase}/page?v=send` });
    const sLinked = oSent.body.ID;

    await waitFor(() => updatedEvents(oAnaWs, sLinked).length > 0);
    check('envio com previa: message.updated chega ao outro membro', updatedEvents(oAnaWs, sLinked).length > 0, oAnaWs.events);

    const oLinked = await getAs(sAna, 'pt-BR', `/service/Chat/Messages?$filter=ID eq ${sLinked}&$select=ID&$expand=LinkPreview($select=Title,Status)`);

    check('mensagem traz a previa ligada em background', oLinked.body.value[0]?.LinkPreview?.Title === 'Pagina & teste', oLinked.body);

    const oOff = await sendMessage(sDavi, { Conversation_ID: sDirect, Text: `Sem previa ${sBase}/page?v=off`, LinkPreview: false });

    await wait(400);
    check('LinkPreview=false nao gera previa', !(await rowOf(sDavi, oOff.body.ID, 'ID,LinkPreview_ID')).LinkPreview_ID && updatedEvents(oAnaWs, oOff.body.ID).length === 0);

    check('quem nao enviou nao remove a previa (403)', (await removePreview(sAna, sLinked)).status === 403);

    const oRemoved = await removePreview(sDavi, sLinked);

    check('remetente remove a previa: nula', oRemoved.status === 200 && !oRemoved.body.LinkPreview_ID, oRemoved.body);

    const oEdited = await editMessage(sDavi, { Message_ID: sLinked, Text: `Editada ${sBase}/page?v=edit` });

    await wait(400);
    check('editar nao recria a previa removida', oEdited.status === 200 && !(await rowOf(sDavi, sLinked, 'ID,LinkPreview_ID')).LinkPreview_ID);

    oAnaWs.socket.close();
    oPage.Server.close();

}

async function waitFor(fCondition, iAttempts = 40) {

    for (let iAttempt = 0; iAttempt < iAttempts && !fCondition(); iAttempt += 1) {
        await wait(100);
    }

}

(async () => {
    const sDavi = await login('davi');
    const sAna = await login('ana@resenha.dev');
    const sJoao = await login('joao');

    check('sem token = 401', (await http('GET', '/service/Chat/Conversations')).status === 401);
    check('token invalido = 401', (await http('GET', '/service/Chat/Conversations', 'x')).status === 401);

    const oDavi = await http('GET', '/service/Chat/Conversations?$select=ID,Name,UnreadCount&$orderby=Name', sDavi);
    check('davi ve Geral, Projeto X, Direct com ana, Avisos e Off-topic', oDavi.body.value.length === 5, oDavi.body);
    check('UnreadCount davi/Geral = 2', find(oDavi.body.value, GERAL)?.UnreadCount === 2, oDavi.body);

    const oAna = await http('GET', '/service/Chat/Conversations?$select=ID,UnreadCount', sAna);
    check('UnreadCount ana/Geral = 4', find(oAna.body.value, GERAL)?.UnreadCount === 4, oAna.body);

    const oJoao = await http('GET', '/service/Chat/Conversations?$select=ID,Name', sJoao);
    check('joao so ve Geral', oJoao.body.value.length === 1 && oJoao.body.value[0].ID === GERAL, oJoao.body);
    check('joao nao le o grupo por chave', (await http('GET', `/service/Chat/Conversations(${PROJETO})`, sJoao)).status === 404);
    const oJoaoMsgs = await http('GET', `/service/Chat/Messages?$filter=Conversation_ID eq ${PROJETO}`, sJoao);
    check('joao nao le mensagens do grupo', oJoaoMsgs.body.value.length === 0, oJoaoMsgs.body);
    const oJoaoAll = await http('GET', '/service/Chat/Messages', sJoao);
    check('joao so ve mensagens do Geral', oJoaoAll.body.value.length === 6, oJoaoAll.body.value.length);
    const oJoaoExpand = await http('GET', '/service/Chat/Conversations?$expand=Messages', sJoao);
    check('expand Messages recusado (EXPAND_IS_RESTRICTED)', oJoaoExpand.status === 400 && oJoaoExpand.body.error.code === 'EXPAND_IS_RESTRICTED', oJoaoExpand.body);
    const oJoaoNav = await http('GET', `/service/Chat/Conversations(${GERAL})/Messages`, sJoao);
    check('navegacao Conversations(id)/Messages so do Geral', oJoaoNav.body.value.length === 6, oJoaoNav.body);
    const oJoaoMembers = await http('GET', `/service/Chat/Members?$filter=Conversation_ID eq ${PROJETO}`, sJoao);
    check('joao nao ve membros do grupo', oJoaoMembers.body.value.length === 0, oJoaoMembers.body);
    const oSend = await http('POST', '/service/Chat/SendMessage', sJoao, { Conversation_ID: PROJETO, Text: 'invasao' });
    check('joao nao envia no grupo (403)', oSend.status === 403, oSend);

    const oSender = await http('GET', '/service/Chat/Messages?$expand=Sender&$top=1', sDavi);
    const oSenderRow = oSender.body.value[0].Sender;
    check('Sender nao vaza Email/PasswordHash', !!oSenderRow && !('Email' in oSenderRow) && !('PasswordHash' in oSenderRow), oSender.body);
    check('Users nao exposto', (await http('GET', '/service/Chat/Users', sDavi)).status === 404);
    const oPeople = await http('GET', '/service/Chat/People', sDavi);
    check('People sem Email', oPeople.status === 200 && !('Email' in oPeople.body.value[0]), oPeople.body);
    const oMe = await http('GET', '/service/Chat/Me', sAna);
    check('Me so a propria linha', oMe.body.value.length === 1 && oMe.body.value[0].Username === 'ana', oMe.body);
    const oPatch = await http('PATCH', `/service/Chat/Me(${DAVI})`, sAna, { About: 'hack' });
    check('ana nao edita o davi', oPatch.status >= 400, oPatch);
    const oEdit = await http('PATCH', `/service/Chat/Me(${ANA})`, sAna, { About: 'Editado' });
    check('ana edita o proprio perfil', oEdit.status === 200 && oEdit.body.About === 'Editado', oEdit);
    const oBlank = await http('PATCH', `/service/Chat/Me(${ANA})`, sAna, { DisplayName: '  ' });
    check('DisplayName vazio rejeitado', oBlank.status === 400, oBlank);
    const oSettings = await http('PATCH', `/service/Chat/MySettings(User_ID=${ANA})`, sAna, { Theme: 'Dark' });
    check('ana edita as proprias settings', oSettings.status === 200 && oSettings.body.Theme === 'Dark', oSettings);
    const oOthers = await http('PATCH', `/service/Chat/MySettings(User_ID=${DAVI})`, sAna, { Theme: 'Dark' });
    check('ana nao edita settings do davi', oOthers.status >= 400, oOthers);
    const oWriteMsg = await http('POST', '/service/Chat/Messages', sAna, { Conversation_ID: GERAL, Text: 'x' });
    check('Messages readonly', oWriteMsg.status >= 400, oWriteMsg.status);
    const oMemberPatch = await http('PATCH', '/service/Chat/Members(c0000000-0000-4000-8000-000000000002)', sAna, { IsPinned: true, Role: 'Owner' });
    check('ana fixa a propria conversa sem mudar Role', oMemberPatch.status === 200 && oMemberPatch.body.IsPinned === true && oMemberPatch.body.Role === 'Member', oMemberPatch);
    const oMemberOther = await http('PATCH', '/service/Chat/Members(c0000000-0000-4000-8000-000000000001)', sAna, { IsPinned: true });
    check('ana nao altera membro alheio', oMemberOther.status >= 400, oMemberOther);

    const oAnaWs = await connect(sAna);
    const oJoaoWs = await connect(sJoao);

    await wait(300);
    check('ws recebe presence.snapshot', oAnaWs.events[0]?.type === 'presence.snapshot', oAnaWs.events);
    check('ws sem token e rejeitado', await connect('x').then(() => false, () => true));

    oJoaoWs.socket.send(JSON.stringify({ type: 'typing', payload: { ConversationId: GERAL } }));
    oAnaWs.socket.send(JSON.stringify({ type: 'ping', payload: {} }));
    await wait(400);
    check('ana recebe typing do joao', oAnaWs.events.some((o) => o.type === 'typing' && o.payload.UserId === JOAO), oAnaWs.events);
    check('joao nao recebe o proprio typing', !oJoaoWs.events.some((o) => o.type === 'typing'), oJoaoWs.events);
    check('ping gera pong', oAnaWs.events.some((o) => o.type === 'pong'), oAnaWs.events);
    oJoaoWs.socket.send(JSON.stringify({ type: 'typing', payload: { ConversationId: PROJETO } }));
    await wait(300);
    check('typing em conversa alheia e ignorado', oAnaWs.events.filter((o) => o.type === 'typing').length === 1, oAnaWs.events);
    oAnaWs.socket.send(JSON.stringify({ type: 'typing', payload: { ConversationId: GERAL, Activity: 'recording' } }));
    await wait(300);
    check('typing recording chega ao outro membro', oJoaoWs.events.some((o) => o.type === 'typing' && o.payload.UserId === ANA && o.payload.Activity === 'recording'), oJoaoWs.events);
    oAnaWs.socket.send(JSON.stringify({ type: 'typing', payload: { ConversationId: GERAL } }));
    await wait(300);
    check('typing sem Activity chega como typing', oJoaoWs.events.some((o) => o.type === 'typing' && o.payload.UserId === ANA && o.payload.Activity === 'typing'), oJoaoWs.events);
    const iAnaTypingBefore = oJoaoWs.events.filter((o) => o.type === 'typing' && o.payload.UserId === ANA).length;
    oAnaWs.socket.send(JSON.stringify({ type: 'typing', payload: { ConversationId: GERAL, Activity: 'hack' } }));
    await wait(300);
    check('typing com Activity invalida descartado', oJoaoWs.events.filter((o) => o.type === 'typing' && o.payload.UserId === ANA).length === iAnaTypingBefore, oJoaoWs.events);

    const oOnline = await http('GET', '/service/Chat/People?$select=ID,IsOnline', sDavi);
    check('People.IsOnline via hub', find(oOnline.body.value, ANA)?.IsOnline === true && find(oOnline.body.value, DAVI)?.IsOnline === false, oOnline.body);

    const oDaviWs = await connect(sDavi);

    await wait(300);
    check('presence.changed online do davi', oAnaWs.events.some((o) => o.type === 'presence.changed' && o.payload.IsOnline && o.payload.UserId === DAVI), oAnaWs.events);

    const oSent = await http('POST', '/service/Chat/SendMessage', sDavi, { Conversation_ID: GERAL, Text: '  Mensagem em tempo real  ' });
    check('SendMessage com Text trim', oSent.status < 300 && oSent.body.Text === 'Mensagem em tempo real', oSent);
    await wait(400);
    const oCreated = oAnaWs.events.find((o) => o.type === 'message.created');
    check('ana recebe message.created', oCreated?.payload.MessageId === oSent.body.ID && oCreated.payload.SenderId === DAVI, oAnaWs.events);
    check('joao recebe message.created', oJoaoWs.events.some((o) => o.type === 'message.created'));

    const oAfter = await http('GET', '/service/Chat/Conversations?$select=ID,UnreadCount,LastMessage', sDavi);
    check('davi 0 nao lidas e LastMessage atualizada', find(oAfter.body.value, GERAL)?.UnreadCount === 0 && find(oAfter.body.value, GERAL)?.LastMessage === 'Mensagem em tempo real', oAfter.body);
    const oAnaAfter = await http('GET', '/service/Chat/Conversations?$select=ID,UnreadCount', sAna);
    check('ana 5 nao lidas', find(oAnaAfter.body.value, GERAL)?.UnreadCount === 5, oAnaAfter.body);

    const oRead = await http('POST', '/service/Chat/MarkAsRead', sAna, { Conversation_ID: GERAL });
    check('MarkAsRead 204', oRead.status === 204, oRead);
    await wait(300);
    check('conversation.read publicado', oJoaoWs.events.some((o) => o.type === 'conversation.read' && o.payload.UserId === ANA), oJoaoWs.events);
    const oAnaRead = await http('GET', '/service/Chat/Conversations?$select=ID,UnreadCount', sAna);
    check('ana 0 nao lidas apos MarkAsRead', find(oAnaRead.body.value, GERAL)?.UnreadCount === 0, oAnaRead.body);
    check('MarkAsRead em grupo alheio = 403', (await http('POST', '/service/Chat/MarkAsRead', sJoao, { Conversation_ID: PROJETO })).status === 403);
    check('SendMessage vazio = 400', (await http('POST', '/service/Chat/SendMessage', sDavi, { Conversation_ID: GERAL, Text: '   ' })).status === 400);

    oDaviWs.socket.close();
    await wait(500);
    check('presence.changed offline com LastSeenAt', oAnaWs.events.some((o) => o.type === 'presence.changed' && !o.payload.IsOnline && o.payload.LastSeenAt), oAnaWs.events);
    const oSeen = await http('GET', '/service/Chat/People?$select=ID,LastSeenAt', sAna);
    check('LastSeenAt gravado', !!find(oSeen.body.value, DAVI)?.LastSeenAt, oSeen.body);

    const readAs = (sToken, sLocale, sPath) => fetch(`http://${HOST}${sPath}`, {
        headers: { Authorization: `Bearer ${sToken}`, 'Accept-Language': sLocale }
    }).then((oResponse) => oResponse.json());
    const oLocaleGroup = await http('POST', '/service/Chat/CreateConversation', sDavi, { Kind: 'Group', Name: 'Idioma', MemberIds: [ANA] });
    const sLocaleGroup = oLocaleGroup.body.ID;
    const sCreatedEn = 'Davi Castro created the group "Idioma"';
    const sCreatedPt = 'Davi Castro criou o grupo "Idioma"';
    const oMessagesPath = `/service/Chat/Messages?$filter=Conversation_ID eq ${sLocaleGroup}&$orderby=createdAt`;

    check('aviso do sistema em ingles com Accept-Language en', (await readAs(sDavi, 'en', oMessagesPath)).value[0]?.Text === sCreatedEn);
    check('aviso do sistema em portugues com pt-BR', (await readAs(sDavi, 'pt-BR', oMessagesPath)).value[0]?.Text === sCreatedPt);
    check('aviso sem $select de Kind ainda traduz', (await readAs(sDavi, 'en', `/service/Chat/Messages?$filter=Conversation_ID eq ${sLocaleGroup}&$select=ID,Text&$orderby=createdAt`)).value[0]?.Text === sCreatedEn);
    check('LastMessage do grupo traduzido em ingles', (await readAs(sDavi, 'en', `/service/Chat/Conversations(${sLocaleGroup})`)).LastMessage === sCreatedEn);
    const oEnMembers = await readAs(sAna, 'en', `/service/Chat/Members?$filter=User_ID eq ${ANA} and Conversation_ID eq ${sLocaleGroup}&$expand=Conversation`);
    check('Members com $expand=Conversation traz LastMessage em ingles', oEnMembers.value?.[0]?.Conversation?.LastMessage === sCreatedEn, oEnMembers);
    await http('POST', '/service/Chat/SendMessage', sDavi, { Conversation_ID: sLocaleGroup, Text: 'Oi pessoal' });
    check('mensagem normal: LastMessage sem traducao', (await readAs(sDavi, 'en', `/service/Chat/Conversations(${sLocaleGroup})`)).LastMessage === 'Oi pessoal');
    const sMetadata = await fetch(`http://${HOST}/service/Chat/$metadata`).then((oResponse) => oResponse.text());
    check('chaves de traducao nao expostas no $metadata', !/SystemKey|SystemArgs|LastMessageKey|LastMessageArgs/.test(sMetadata));

    const oReg = await http('POST', '/auth/register', null, { Email: 'Maria@Resenha.dev', Password: '123456', DisplayName: 'Maria', Username: 'maria' });
    check('register 201', oReg.status === 201 && oReg.body.User.Username === 'maria' && !!oReg.body.AccessToken, oReg);
    check('register e-mail duplicado 409', (await http('POST', '/auth/register', null, { Email: 'maria@resenha.dev', Password: '123456', DisplayName: 'M', Username: 'maria2' })).status === 409);
    check('register usuario duplicado 409', (await http('POST', '/auth/register', null, { Email: 'm2@resenha.dev', Password: '123456', DisplayName: 'M', Username: 'maria' })).status === 409);
    check('register senha curta 400', (await http('POST', '/auth/register', null, { Email: 'm3@resenha.dev', Password: '123', DisplayName: 'M', Username: 'maria3' })).status === 400);
    check('register usuario invalido 400', (await http('POST', '/auth/register', null, { Email: 'm3@resenha.dev', Password: '123456', DisplayName: 'M', Username: 'A B' })).status === 400);
    const oMariaConv = await http('GET', '/service/Chat/Conversations?$select=ID,Name,UnreadCount', oReg.body.AccessToken);
    check('maria entrou no Geral', oMariaConv.body.value.length === 1 && oMariaConv.body.value[0].ID === GERAL, oMariaConv.body);
    const oBad = await http('POST', '/auth/login', null, { Login: 'davi', Password: 'errada' });
    check('login errado 401 generico', oBad.status === 401 && !!oBad.body.error.message, oBad);
    check('login com username', (await http('POST', '/auth/login', null, { Login: 'maria', Password: '123456' })).status === 200);

    const oLogin = await http('POST', '/auth/login', null, { Login: 'davi', Password: '123456' });
    const oRefresh = await http('POST', '/auth/refresh', null, { RefreshToken: oLogin.body.RefreshToken });
    check('refresh rotaciona', oRefresh.status === 200 && oRefresh.body.RefreshToken !== oLogin.body.RefreshToken, oRefresh);
    check('refresh antigo revogado 401', (await http('POST', '/auth/refresh', null, { RefreshToken: oLogin.body.RefreshToken })).status === 401);
    check('logout 204', (await http('POST', '/auth/logout', null, { RefreshToken: oRefresh.body.RefreshToken })).status === 204);
    check('refresh apos logout 401', (await http('POST', '/auth/refresh', null, { RefreshToken: oRefresh.body.RefreshToken })).status === 401);

    await mediaChecks(sDavi, sAna, sJoao, oAnaWs);
    await securityChecks(sDavi, sAna, sJoao);
    await pdfThumbnailChecks(sAna);
    await audioChecks(sDavi, sAna);
    await viewOnceChecks(sDavi, sAna, sJoao, oAnaWs);
    await editChecks(sDavi, sAna, sJoao);
    const oDeleteRefs = await deleteChecks(sDavi, sAna, sJoao);
    await forwardChecks(sDavi, sAna, sJoao, oDeleteRefs);
    await videoForwardChecks(sDavi, oDeleteRefs.sGroupId);
    await moderationChecks(sDavi, sAna, sJoao);
    await forwardRateChecks(oReg.body.AccessToken);
    // Recibos dependem de quem está online: os sockets do fluxo principal fecham antes.
    oAnaWs.socket.close();
    oJoaoWs.socket.close();
    await wait(300);
    await reactionChecks(sDavi, sAna, sJoao, oReg.body.AccessToken);
    await receiptChecks(sDavi, sAna, sJoao, oReg.body.AccessToken);
    await mentionChecks(sDavi, sAna, sJoao);
    await searchChecks(sDavi, sAna, sJoao);
    await pinChecks(sDavi, sAna);
    await linkPreviewChecks(sDavi, sAna, sJoao);
    process.exit(process.exitCode || 0);
})().catch((oError) => { console.error(oError); process.exit(1); });
