import Link from 'next/link';
import { desc } from 'drizzle-orm';
import { db } from '@/lib/db';
import { user } from '@genvid/db';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatDateShort } from '@/lib/format';

export default async function OwnerUsersPage() {
  const list = await db.select().from(user).orderBy(desc(user.createdAt)).limit(200);

  return (
    <div className="space-y-4">
      <header>
        <h1>Pengguna</h1>
        <p className="mt-1 text-sm text-muted-foreground">{list.length} pengguna terdaftar.</p>
      </header>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="min-w-full text-sm">
            <thead className="border-b text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">HP</th>
                <th className="px-4 py-3">Tier</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Kredit</th>
                <th className="px-4 py-3">Daftar</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {list.map((u) => (
                <tr key={u.id} className="border-b last:border-b-0">
                  <td className="px-4 py-3">
                    <div className="font-medium">{u.name}</div>
                    {u.role === 'owner' && (
                      <Badge variant="outline" className="mt-0.5">
                        owner
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{u.email}</td>
                  <td className="px-4 py-3 text-muted-foreground">{u.phone ?? '—'}</td>
                  <td className="px-4 py-3">{u.tier}</td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={
                        u.subscriptionStatus === 'active'
                          ? 'success'
                          : u.subscriptionStatus === 'expired'
                            ? 'destructive'
                            : 'secondary'
                      }
                    >
                      {u.subscriptionStatus}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">{u.creditsRemaining}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {formatDateShort(u.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      className="text-sm underline-offset-4 hover:underline"
                      href={`/owner/users/${u.id}`}
                    >
                      Detail
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
