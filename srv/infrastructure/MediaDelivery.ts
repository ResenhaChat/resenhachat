import cds from '@sap/cds';

export type DeliveredRow = Record<string, unknown>;

export type DeliveryPlan = {
    MimeType: string;
    Inline: boolean;
    NoStore: boolean;
};

type HttpRequest = {
    method?: string;
    query?: Record<string, unknown>;
    originalUrl?: string;
    url?: string;
};

type HttpPair = {
    req: HttpRequest;
    res: {
        setHeader(Name: string, Value: string): unknown;
        once(Event: 'finish', Listener: () => void): unknown;
    };
};

type QueryColumn = { as?: string; ref?: string[] };

type StreamQuery = { SELECT?: { columns?: QueryColumn[] }; _propertyAccess?: string };

const STREAM_MARKER = '$mediaContentType';

const DISPOSITION_MARKER = '$mediaContentDispositionType';

const FILE_NAME_MARKER = '$mediaContentDispositionFilename';

const PROPERTY_MARKER = '$mediaProperty';

const VIEW_ONCE_MARKER = '$mediaViewOnce';

const ATTACHMENT_ID_MARKER = '$mediaAttachmentId';

const MESSAGE_DELETED_MARKER = '$mediaMessageDeleted';

const MESSAGE_ID_MARKER = '$mediaMessageId';

const BATCH_SUFFIX = '/$batch';

const NO_STORE = 'no-store';

export class MediaDelivery {

    public static streamPropertyOf(Query: unknown): string | undefined {

        const oQuery = Query as StreamQuery | undefined;

        return oQuery?.SELECT?.columns?.some((oColumn) => oColumn.as === STREAM_MARKER) ? oQuery._propertyAccess : undefined;

    }


    public static requireStreamColumns(Query: unknown): void {

        const oQuery = Query as StreamQuery | undefined;
        const aColumns = oQuery?.SELECT?.columns;

        if (!aColumns?.some((oColumn) => oColumn.as === STREAM_MARKER)) {
            return;
        }

        if (!aColumns.some((oColumn) => oColumn.ref?.[0] === 'Kind')) {
            aColumns.push({ ref: ['Kind'] });
        }

        aColumns.push({ ref: ['ID'], as: ATTACHMENT_ID_MARKER } as QueryColumn);
        aColumns.push({ ref: ['Message', 'ID'], as: MESSAGE_ID_MARKER } as QueryColumn);
        aColumns.push({ ref: ['Message', 'IsViewOnce'], as: VIEW_ONCE_MARKER } as QueryColumn);
        aColumns.push({ ref: ['Message', 'DeletedAt'], as: MESSAGE_DELETED_MARKER } as QueryColumn);
        aColumns.push({ val: oQuery?._propertyAccess ?? '', as: PROPERTY_MARKER } as QueryColumn);

    }


    public static isStreamRow(Row: DeliveredRow | undefined): boolean {

        return !!Row && STREAM_MARKER in Row;

    }


    public static isDeletedRow(Row: DeliveredRow): boolean {

        return !!Row[MESSAGE_DELETED_MARKER];

    }


    public static isDownload(): boolean {

        return this.httpOf()?.req.query?.download === '1';

    }


    public static httpMethod(): string | undefined {

        return this.httpOf()?.req.method;

    }


    /** Roda o ouvinte quando a resposta HTTP termina (depois de o stream sair); sem HTTP, roda já. */
    public static whenResponded(Listener: () => void): void {

        const oHttp = this.httpOf();

        if (oHttp) {
            oHttp.res.once('finish', Listener);
            return;
        }

        Listener();

    }


    public static apply(Rows: unknown, planOf: (Row: DeliveredRow, Download: boolean) => DeliveryPlan): void {

        const oHttp = this.httpOf();
        const aRows = (Array.isArray(Rows) ? Rows : [Rows]) as DeliveredRow[];
        const bDownload = this.isDownload();

        aRows
            .filter((oRow) => this.isStreamRow(oRow))
            .forEach((oRow) => this.deliver(oRow, planOf(oRow, bDownload), oHttp));

    }


    private static httpOf(): HttpPair | undefined {

        return cds.context?.http as HttpPair | undefined;

    }


    private static deliver(Row: DeliveredRow, Plan: DeliveryPlan, Http: HttpPair | undefined): void {

        const sDisposition = Plan.Inline ? 'inline' : 'attachment';

        Row[STREAM_MARKER] = Plan.MimeType;
        Row[DISPOSITION_MARKER] = sDisposition;

        if (!Http || this.isBatch(Http.req)) {
            return;
        }

        Http.res.setHeader('Content-Type', Plan.MimeType);
        Http.res.setHeader('Content-Disposition', this.dispositionOf(sDisposition, Row[FILE_NAME_MARKER]));

        if (Plan.NoStore) {
            Http.res.setHeader('Cache-Control', NO_STORE);
        }

    }


    private static isBatch(Request: HttpRequest): boolean {

        return (Request.originalUrl ?? Request.url ?? '').split('?')[0].endsWith(BATCH_SUFFIX);

    }


    private static dispositionOf(Disposition: string, FileName: unknown): string {

        if (typeof FileName !== 'string' || !FileName) {
            return Disposition;
        }

        return `${Disposition}; filename*=UTF-8''${this.encodeRfc5987(FileName)}`;

    }


    private static encodeRfc5987(Value: string): string {

        return encodeURIComponent(Value).replace(/['()*]/g, (sChar) => `%${sChar.charCodeAt(0).toString(16).toUpperCase()}`);

    }

}
