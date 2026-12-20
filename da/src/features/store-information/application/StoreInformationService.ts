import {
  normalizeStoreInformation,
  type StoreInformation,
} from "../domain/storeInformation";
import type { StoreInformationRepository } from "./ports";

/** The shop details printed on documents and used in emails. */
export class StoreInformationService {
  constructor(private readonly repository: StoreInformationRepository) {}

  get(): Promise<StoreInformation> {
    return this.repository.get();
  }

  update(
    information: Omit<StoreInformation, "secondaryPhone"> &
      Partial<Pick<StoreInformation, "secondaryPhone">>,
  ): Promise<StoreInformation> {
    return this.repository.update(
      normalizeStoreInformation({ secondaryPhone: "", ...information }),
    );
  }
}
