import type { StoreInformation } from "../domain/storeInformation";

/** Ports of the store-information feature, implemented by its adapters. */
export interface StoreInformationRepository {
  get(): Promise<StoreInformation>;
  update(information: StoreInformation): Promise<StoreInformation>;
  /** Stores `information` unless the shop details already exist. */
  initialize(information: StoreInformation): Promise<void>;
}
