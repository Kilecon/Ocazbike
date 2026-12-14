import { withEmailStatus } from "./emailStatus";
import type {
  EmailStatusReader,
  OperationFilters,
  OperationRepository,
} from "./ports";
import { found, type OperationCounts } from "./views";

/** What the shop consults: workload counters, operation lists and details. */
export class OperationQueries {
  constructor(
    private readonly operations: OperationRepository,
    private readonly emails: EmailStatusReader,
  ) {}

  /** Operations still awaiting an action from the shop, by type and status. */
  countActive(): Promise<OperationCounts> {
    return this.operations.countOperations();
  }

  async list(filters: OperationFilters) {
    const page = await this.operations.listOperations(filters);
    return {
      ...page,
      operations: await withEmailStatus(this.emails, page.operations),
    };
  }

  async get(id: number) {
    const operation = found(await this.operations.getOperation(id));
    return (await withEmailStatus(this.emails, [operation]))[0];
  }
}
