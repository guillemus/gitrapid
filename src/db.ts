import postgres from 'postgres'

export type Sql = postgres.Sql

// Workers can't keep connections between requests, so each request opens its own.
export function connect(url: string) {
    return postgres(url, { max: 1, fetch_types: false })
}
