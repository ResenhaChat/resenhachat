const HOUR_MILLIS = 60 * 60 * 1000;

const KB = 1024;

export const LINK_PREVIEW_LOOPBACK_ENV = 'RESENHA_LINKPREVIEW_ALLOW_LOOPBACK';

export const LINK_ALLOWED_PORTS: readonly string[] = ['80', '443'];

export const LINK_FETCH = {
    timeoutMillis: 5000,
    pageMaxBytes: 512 * KB,
    imageMaxBytes: 5 * KB * KB,
    maxRedirects: 3,
    maxConcurrent: 4,
    userAgent: 'ResenhaLinkPreview/1.0',
    redirectStatuses: [301, 302, 303, 307, 308]
} as const;

export const LINK_PREVIEW = {
    maxUrlLength: 2000,
    okTtlMillis: 24 * HOUR_MILLIS,
    failedTtlMillis: HOUR_MILLIS,
    titleMaxLength: 300,
    descriptionMaxLength: 500,
    siteNameMaxLength: 100,
    imageMaxWidth: 600,
    imageQuality: 80,
    imageMimeType: 'image/webp',
    maxInputPixels: 16000000,
    previewsPerMinute: 30,
    staleAfterMillis: 7 * 24 * HOUR_MILLIS
} as const;

export const LINK_PREVIEW_STATUS = {
    Ok: 'Ok',
    Failed: 'Failed'
} as const;
