export class ConcurrencyLimiter {

    private Active = 0;

    constructor(private readonly MaxActive: number) { }


    /** Sem fila: quando está cheio, a chamada é descartada. */
    public tryAcquire(): boolean {

        if (this.Active >= this.MaxActive) {
            return false;
        }

        this.Active += 1;

        return true;

    }


    public release(): void {

        this.Active = Math.max(0, this.Active - 1);

    }

}
