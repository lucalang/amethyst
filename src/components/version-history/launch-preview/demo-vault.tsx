import { PageContainer } from "historical/components/layout/app-shell";
import { SecretVault } from "historical/components/vault/secret-vault";
import "./vault-api";

/** The original Vault page (9e07dd9's render) with no finds; codes are answered by vault-api.ts. */
export default function DemoVault() {
  return (
    <PageContainer>
      <SecretVault finds={[]} />
    </PageContainer>
  );
}
