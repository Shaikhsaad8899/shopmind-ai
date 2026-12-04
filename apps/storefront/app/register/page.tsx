import { SignInScreen } from "@shopmind/frontend-auth";

export default function RegisterPage() {
  return <SignInScreen client="STOREFRONT" accountPath="/account" register />;
}
