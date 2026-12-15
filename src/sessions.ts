import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { Sql } from './db'

export type Session = { token: string; login: string; name: string | null }

// Where tokens live. Swap the implementation to move storage elsewhere.
export type SessionStore = {
    get(id: string): Promise<Session | null>
    set(id: string, session: Session): Promise<void>
    delete(id: string): Promise<void>
}

export function pgSessionStore(sql: Sql): SessionStore {
    return {
        async get(id) {
            const [row] = await sql<Session[]>`
                select token, login, name from sessions where id = ${id}
            `
            return row ?? null
        },
        async set(id, { token, login, name }) {
            await sql`
                insert into sessions (id, token, login, name)
                values (${id}, ${token}, ${login}, ${name})
                on conflict (id) do update
                set token = excluded.token, login = excluded.login, name = excluded.name
            `
        },
        async delete(id) {
            await sql`delete from sessions where id = ${id}`
        },
    }
}

const COOKIE = 'gitrapid_session'

export function getSessionId(c: Context) {
    return getCookie(c, COOKIE)
}

export function setSessionId(c: Context, id: string) {
    setCookie(c, COOKIE, id, {
        path: '/',
        httpOnly: true,
        sameSite: 'Lax',
        secure: new URL(c.req.url).protocol === 'https:',
        maxAge: 60 * 60 * 24 * 365,
    })
}

export function clearSessionId(c: Context) {
    deleteCookie(c, COOKIE, { path: '/' })
}
