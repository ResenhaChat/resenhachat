const TEXT_FIELD = 'Text';

const TEXT_MATCH_FUNCTIONS: readonly string[] = ['contains', 'startswith', 'endswith', 'indexof', 'matchespattern'];

type CqlNode = Record<string, unknown>;

export class SearchTerms {

    /** Procura no where do CQN uma função de texto sobre Text com algum termo menor que MinLength (o $filter do front chega assim). */
    public static hasShortTextTerm(Node: unknown, MinLength: number): boolean {

        if (Array.isArray(Node)) {
            return Node.some((oChild) => SearchTerms.hasShortTextTerm(oChild, MinLength));
        }

        if (!SearchTerms.isNode(Node)) {
            return false;
        }

        if (SearchTerms.isShortTextMatch(Node, MinLength)) {
            return true;
        }

        return Object.values(Node).some((oChild) => SearchTerms.hasShortTextTerm(oChild, MinLength));

    }


    /** $search (busca livre do OData) não é suportada: o front usa só $filter com contains. */
    public static usesFreeSearch(Query: unknown): boolean {

        const oSelect = SearchTerms.isNode(Query) ? Query.SELECT : undefined;

        return SearchTerms.isNode(oSelect) && oSelect.search !== undefined && oSelect.search !== null;

    }


    private static isShortTextMatch(Node: CqlNode, MinLength: number): boolean {

        if (typeof Node.func !== 'string' || !TEXT_MATCH_FUNCTIONS.includes(Node.func.toLowerCase()) || !Array.isArray(Node.args)) {
            return false;
        }

        const [oField, ...aTerms] = Node.args as unknown[];

        return SearchTerms.isTextOperand(oField) && aTerms.some((oTerm) => SearchTerms.literalsOf(oTerm).some((sLiteral) => sLiteral.trim().length < MinLength));

    }


    private static isTextOperand(Node: unknown): boolean {

        if (!SearchTerms.isNode(Node)) {
            return false;
        }

        if (Array.isArray(Node.ref)) {
            return Node.ref.at(-1) === TEXT_FIELD;
        }

        return Array.isArray(Node.args) && Node.args.some((oArg) => SearchTerms.isTextOperand(oArg));

    }


    /** Literais de texto do termo, inclusive dentro de funções (ex.: tolower('a')). */
    private static literalsOf(Node: unknown): string[] {

        if (Array.isArray(Node)) {
            return Node.flatMap((oChild) => SearchTerms.literalsOf(oChild));
        }

        if (!SearchTerms.isNode(Node)) {
            return [];
        }

        if (typeof Node.val === 'string') {
            return [Node.val];
        }

        return Array.isArray(Node.args) ? SearchTerms.literalsOf(Node.args) : [];

    }


    private static isNode(Node: unknown): Node is CqlNode {

        return typeof Node === 'object' && Node !== null;

    }

}
