import { createFileRoute, redirect } from '@tanstack/react-router';
import { AccountPage } from '@/features/accounts/AccountForms.tsx';
import { currentAccount } from '@/features/accounts/server.ts';

export const Route = createFileRoute('/account/')({
  loader: async () => {
    const account = await currentAccount();
    if (!account) throw redirect({ to: '/account/sign-in' });
    return account;
  },
  component: function Account() {
    return <AccountPage account={Route.useLoaderData()} />;
  },
});
