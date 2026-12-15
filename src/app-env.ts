import type { GitHub } from './github'
import type { Session, SessionStore } from './sessions'

export type AppEnv = {
    Bindings: { HYPERDRIVE: Hyperdrive }
    Variables: { store: SessionStore; session: Session; gh: GitHub }
}
