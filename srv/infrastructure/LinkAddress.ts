import cds from '@sap/cds';
import net from 'node:net';
import { LINK_PREVIEW_LOOPBACK_ENV } from '@/constants/link-preview';

type Cidr = { Base: number; Bits: number };

const PRIVATE_IPV4_RANGES: readonly Cidr[] = [
    rangeOf('0.0.0.0', 8),
    rangeOf('10.0.0.0', 8),
    rangeOf('100.64.0.0', 10),
    rangeOf('127.0.0.0', 8),
    rangeOf('169.254.0.0', 16),
    rangeOf('172.16.0.0', 12),
    rangeOf('192.0.0.0', 24),
    rangeOf('192.0.2.0', 24),
    rangeOf('192.88.99.0', 24),
    rangeOf('192.168.0.0', 16),
    rangeOf('198.18.0.0', 15),
    rangeOf('198.51.100.0', 24),
    rangeOf('203.0.113.0', 24),
    rangeOf('224.0.0.0', 4),
    rangeOf('240.0.0.0', 4)
];

const LOOPBACK_IPV4 = rangeOf('127.0.0.0', 8);

const EMBEDDED_IPV4_PATTERN = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/;

const BRACKETS_PATTERN = /^\[|\]$/g;

const LOCALHOST_NAMES: readonly string[] = ['localhost'];

export class LinkAddress {

    /** Só para testes locais: flag de ambiente, nunca em produção (cds.env.production ou VCAP). */
    public static isLoopbackAllowed(): boolean {

        return process.env[LINK_PREVIEW_LOOPBACK_ENV] === '1' && !cds.env.production && !process.env.VCAP_APPLICATION;

    }


    public static isLoopbackHost(Hostname: string): boolean {

        const sHost = Hostname.replace(BRACKETS_PATTERN, '').toLowerCase();

        if (LOCALHOST_NAMES.includes(sHost) || sHost.endsWith('.localhost') || sHost === '::1') {
            return true;
        }

        return net.isIP(sHost) === 4 && inRange(ipv4ToNumber(sHost), LOOPBACK_IPV4);

    }


    public static isBlockedHostname(Hostname: string): boolean {

        const sHost = Hostname.toLowerCase();

        if (LOCALHOST_NAMES.includes(sHost) || sHost.endsWith('.localhost')) {
            return !this.isLoopbackAllowed();
        }

        return false;

    }


    /** Endereço IP que não pode ser alcançado pelo servidor (privado, reservado, loopback, link-local, metadados, NAT64, 6to4). */
    public static isBlocked(Address: string): boolean {

        const iVersion = net.isIP(Address);

        if (iVersion === 4) {
            return this.isBlockedIpv4(Address);
        }

        if (iVersion === 6) {
            return this.isBlockedIpv6(Address);
        }

        return true;

    }


    private static isBlockedIpv4(Address: string): boolean {

        const iNumber = ipv4ToNumber(Address);

        if (inRange(iNumber, LOOPBACK_IPV4) && this.isLoopbackAllowed()) {
            return false;
        }

        return PRIVATE_IPV4_RANGES.some((oRange) => inRange(iNumber, oRange));

    }


    private static isBlockedIpv6(Address: string): boolean {

        const aGroups = hextetsOf(Address);

        if (isMappedV4(aGroups)) {
            return true;
        }

        if (isLoopbackV6(aGroups)) {
            return !this.isLoopbackAllowed();
        }

        return isReservedV6(aGroups);

    }

}


function rangeOf(Address: string, Bits: number): Cidr {

    return { Base: ipv4ToNumber(Address), Bits };

}


function isMappedV4(aGroups: number[]): boolean {

    return aGroups.slice(0, 5).every((iGroup) => iGroup === 0) && aGroups[5] === 0xffff;

}


function isLoopbackV6(aGroups: number[]): boolean {

    return aGroups.slice(0, 7).every((iGroup) => iGroup === 0) && aGroups[7] === 1;

}


/** ::/96 (inclui ::), NAT64, 2002::/16 (6to4), 2001:0::/32 (Teredo), 2001:db8::/32, 100::/64, fc00::/7, fe80::/10 (e fec0::/10), ff00::/8. */
function isReservedV6(aGroups: number[]): boolean {

    const [iFirst, iSecond, iThird, iFourth] = aGroups;

    return aGroups.slice(0, 6).every((iGroup) => iGroup === 0)
        || (iFirst === 0x64 && iSecond === 0xff9b)
        || iFirst === 0x2002
        || (iFirst === 0x2001 && (iSecond === 0 || iSecond === 0xdb8))
        || (iFirst === 0x100 && iSecond === 0 && iThird === 0 && iFourth === 0)
        || (iFirst & 0xfe00) === 0xfc00
        || (iFirst & 0xff80) === 0xfe80
        || (iFirst & 0xff00) === 0xff00;

}


function ipv4ToNumber(Address: string): number {

    return Address.split('.').reduce((iAcc: number, sPart: string) => ((iAcc << 8) | Number(sPart)) >>> 0, 0);

}


function inRange(iNumber: number, Range: Cidr): boolean {

    const iMask = (0xffffffff << (32 - Range.Bits)) >>> 0;

    return ((iNumber & iMask) >>> 0) === ((Range.Base & iMask) >>> 0);

}


function hextetsOf(Address: string): number[] {

    const sNormalized = Address.replace(EMBEDDED_IPV4_PATTERN, (_sMatch: string, ...aParts: string[]) => {

        const iHigh = (Number(aParts[0]) << 8) | Number(aParts[1]);
        const iLow = (Number(aParts[2]) << 8) | Number(aParts[3]);

        return `${iHigh.toString(16)}:${iLow.toString(16)}`;

    });
    const [sHead, sTail = ''] = sNormalized.split('::');
    const aHead = sHead ? sHead.split(':') : [];
    const aTail = sTail ? sTail.split(':') : [];
    const aFill = new Array<string>(8 - aHead.length - aTail.length).fill('0');

    return [...aHead, ...aFill, ...aTail].map((sGroup: string) => parseInt(sGroup, 16));

}
