import type { GitHub } from './github'
import type { Session, SessionStore } from './sessions'

export type AppEnv = {
    Bindings: { DATABASE_URL: string }
    Variables: { store: SessionStore; session: Session; gh: GitHub }
}
