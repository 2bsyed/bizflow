import { notFound } from 'next/navigation';
import { requirePageOrgContext } from '@/lib/auth/context';
import { getProductDetails, listWarehouses } from '@/repositories/inventory.repository';
import { ProductDetailClient } from '@/features/inventory/ProductDetailClient';

export const dynamic = 'force-dynamic';

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requirePageOrgContext('products:view');

  try {
    const [details, warehouses] = await Promise.all([
      getProductDetails(ctx.supabase, ctx.organization.id, id),
      listWarehouses(ctx.supabase, ctx.organization.id),
    ]);

    return (
      <ProductDetailClient
        product={details.product as never}
        balances={details.balances as never}
        movements={details.movements as never}
        warehouses={warehouses}
      />
    );
  } catch {
    notFound();
  }
}
