// Shared by the API (da) and the SPA: keep this package free of imports from
// either application, and of browser- or server-only APIs.
export { previewClients, previewData, previewDocuments } from "./fixtures";
export { formatDocumentAmount, formatDocumentDate } from "./format";
export { formatCents, type LineAmounts, lineTotalCents } from "./pricing";
export {
  documentTemplates,
  renderDocumentTemplate,
  renderDocumentTemplateFromData,
} from "./render";
export { documentDataFromSnapshot } from "./snapshot";
export { EMPTY_STORE_INFORMATION } from "./storeInformation";
export { documentLogo, ocazbikeLogo } from "./templates/layout";
export type {
  DocumentIssuer,
  DocumentPaymentMethod,
  DocumentTemplateAudience,
  DocumentTemplateBillingDocument,
  DocumentTemplateClient,
  DocumentTemplateData,
  DocumentTemplateLine,
  DocumentTemplatePreviewData,
  DocumentTemplateType,
  IssuedDocument,
} from "./types";
