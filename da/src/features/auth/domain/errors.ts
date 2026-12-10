import { AppError } from "../../../kernel/AppError";

export class AuthenticationError extends AppError {
  readonly statusCode: number = 401;
  readonly code: string = "UNAUTHORIZED";

  constructor(message = "Not authenticated") {
    super(message);
    this.name = "AuthenticationError";
  }
}

export class InvalidAuthTokenError extends AppError {
  readonly statusCode = 401;
  readonly code = "INVALID_AUTH_TOKEN";

  constructor() {
    super("Invalid token");
    this.name = "InvalidAuthTokenError";
  }
}

export class InvalidCredentialsError extends AuthenticationError {
  constructor() {
    super("Invalid credentials");
    this.name = "InvalidCredentialsError";
  }
}

export class ForbiddenAppError extends AppError {
  readonly statusCode = 403;
  readonly code = "FORBIDDEN_APP";

  constructor() {
    super("Forbidden application");
    this.name = "ForbiddenAppError";
  }
}

export class ForbiddenRoleError extends AppError {
  readonly statusCode = 403;
  readonly code = "FORBIDDEN";

  constructor() {
    super("Missings rights");
    this.name = "ForbiddenRoleError";
  }
}

export class PasswordChangeRequiredError extends AppError {
  readonly statusCode = 403;
  readonly code = "PASSWORD_CHANGE_REQUIRED";

  constructor() {
    super("Password change required");
    this.name = "PasswordChangeRequiredError";
  }
}

export class DuplicateUserError extends AppError {
  readonly statusCode = 409;
  readonly code = "EMAIL_ALREADY_EXISTS";

  constructor() {
    super("Email already exists");
    this.name = "DuplicateUserError";
  }
}

export class UserNotFoundError extends AppError {
  readonly statusCode = 404;
  readonly code = "USER_NOT_FOUND";

  constructor() {
    super("User not found");
    this.name = "UserNotFoundError";
  }
}

export class UserAlreadyActivatedError extends AppError {
  readonly statusCode = 409;
  readonly code = "USER_ALREADY_ACTIVATED";

  constructor() {
    super("User already activated");
    this.name = "UserAlreadyActivatedError";
  }
}

export class UserAlreadyDeactivatedError extends AppError {
  readonly statusCode = 409;
  readonly code = "USER_ALREADY_DEACTIVATED";

  constructor() {
    super("User already deactivated");
    this.name = "UserAlreadyDeactivatedError";
  }
}

export class InvalidCurrentPasswordError extends AppError {
  readonly statusCode = 400;
  readonly code = "INVALID_CURRENT_PASSWORD";

  constructor() {
    super("Invalid current password");
    this.name = "InvalidCurrentPasswordError";
  }
}

export class InvalidPasswordError extends AppError {
  readonly statusCode = 400;
  readonly code = "INVALID_PASSWORD";

  constructor() {
    super("Invalid password");
    this.name = "InvalidPasswordError";
  }
}

export class InvalidEmailError extends AppError {
  readonly statusCode = 400;
  readonly code = "INVALID_EMAIL";

  constructor() {
    super("Invalid email address");
    this.name = "InvalidEmailError";
  }
}

export class InvalidUserDataError extends AppError {
  readonly statusCode = 400;
  readonly code = "INVALID_USER_DATA";

  constructor() {
    super("Invalid first name or last name");
    this.name = "InvalidUserDataError";
  }
}

export class InvalidRoleError extends AppError {
  readonly statusCode = 400;
  readonly code = "INVALID_ROLE";

  constructor() {
    super("Invalid or unauthorized role");
    this.name = "InvalidRoleError";
  }
}

export class TooManyAttemptsError extends AppError {
  readonly statusCode = 429;
  readonly code = "TOO_MANY_ATTEMPTS";

  constructor(readonly retryAfterSeconds: number) {
    super("Too many failed login attempts, try again later");
    this.name = "TooManyAttemptsError";
  }
}
