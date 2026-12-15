import postgres from 'postgres'

export type Sql = postgres.Sql

// Each request opens its own connection to Hyperdrive, which keeps the pool to Postgres.
export function connect(url: string) {
    return postgres(url, { max: 1, fetch_types: false })
}
