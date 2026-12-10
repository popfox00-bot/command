// Design → Map Art Builder: what Design sends over (a block map or a 3D model, as its text), kept in memory until
// the Builder opens and takes it (once).
let pending = null;
/** Sends `{ text, name, label }` to the Builder. */
export const handOff = (x) => { pending = x; };
/** What was sent, if anything (then forgotten). */
export const takeHandOff = () => { const p = pending; pending = null; return p; };
