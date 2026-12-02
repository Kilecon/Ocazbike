import logoUrl from "../../assets/ocazbike-logo.png";
import { documentStyles } from "../styles";

/**
 * The Ocazbike logo, used by the documents and the SPA: a URL in the SPA
 * bundle, a file path on the server.
 */
export const ocazbikeLogo: string = logoUrl;

export const documentLogo = `<img class="logo" src="${logoUrl}" alt="OCAZBIKE" width="70" height="60">`;

export function createDocumentHtml(content: string): string {
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Modèle de document {{company_name}}</title>
  <style>${documentStyles}</style>
</head>
<body>
  <main class="sheet">
${content}
  </main>
</body>
</html>`;
}
