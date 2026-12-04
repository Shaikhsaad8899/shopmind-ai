import { SignInScreen } from "@shopmind/frontend-auth";

export default function LoginPage() {
  return <SignInScreen client="STOREFRONT" accountPath="/account" />;
}
