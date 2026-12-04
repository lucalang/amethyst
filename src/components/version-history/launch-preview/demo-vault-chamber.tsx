import { SecretVault } from "historical/components/vault/secret-vault";
import "./vault-api";

/**
 * The 3D Vault chamber page (a4b36ec onwards) for a visitor with no finds, no avatar and no artwork,
 * so the chamber shows its own empty looks; codes are answered by vault-api.ts.
 */
export default function DemoVaultChamber() {
  return <SecretVault finds={[]} profile={{ name: "Demo visitor", avatarUrl: null }} samples={{ portrait: null, square: null }} />;
}
