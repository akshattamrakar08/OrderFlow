declare const transactionBrand: unique symbol;

/**
 * Opaque handle for an open database transaction. Services receive it from
 * `DatabaseConnection.runInTransaction` and pass it to DAO functions; they never
 * look inside it. Only this folder knows what it really is.
 */
export type Transaction = { readonly [transactionBrand]: true };
