import { AppError } from "../../../kernel/AppError";

export class InvalidClientError extends AppError {
  readonly statusCode = 400;
  readonly code = "INVALID_CLIENT";
}

/** Words shorter than three characters cannot use the search index. */
export class ClientSearchTooShortError extends AppError {
  readonly statusCode = 422;
  readonly code = "CLIENT_SEARCH_TOO_SHORT";

  constructor() {
    super("Search must contain a word of at least 3 characters");
  }
}

export class ClientNotFoundError extends AppError {
  readonly statusCode = 404;
  readonly code = "CLIENT_NOT_FOUND";

  constructor() {
    super("Client not found");
  }
}
