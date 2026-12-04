import { SignInScreen } from "@shopmind/frontend-auth";

export default function LoginPage() {
  return <SignInScreen client="ADMIN" accountPath="/dashboard" />;
}
