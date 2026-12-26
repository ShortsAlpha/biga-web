interface Asked<J, R> { job: J; owner: object | undefined; done(r: R | null | Promise<R>): void }

/** Jobs one after the other. Of those that wait, only the newest of each owner is still worth doing; the older ones get null. */
export class Line<J, R> {
  private readonly waiting: Asked<J, R>[] = [];
  private busy = false;
  constructor(private readonly work: (job: J) => Promise<R>) {}

  ask(job: J, owner?: object): Promise<R | null> {
    return new Promise((done) => {
      const old = owner ? this.waiting.findIndex((w) => w.owner === owner) : -1;
      const mine = { job, owner, done };
      // In the place of the old one: whoever changes all the time does not fall behind either.
      if (old < 0) this.waiting.push(mine);
      else this.waiting.splice(old, 1, mine)[0]!.done(null);
      this.next();
    });
  }
  private next(): void {
    if (this.busy) return;
    const n = this.waiting.shift();
    if (!n) return;
    this.busy = true;
    const r = this.work(n.job);
    n.done(r);
    const on = () => {
      this.busy = false;
      this.next();
    };
    r.then(on, on);
  }
}
