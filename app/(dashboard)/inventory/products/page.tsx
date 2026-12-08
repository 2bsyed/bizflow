import { requirePageOrgContext } from '@/lib/auth/context';
import {
  listBrands,
  listCategories,
  listProducts,
  listUnits,
} from '@/repositories/inventory.repository';
import { ProductsClient } from '@/features/inventory/ProductsClient';

export const dynamic = 'force-dynamic';

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const ctx = await requirePageOrgContext('products:view');
  const sp = await searchParams;

  const [productsRes, categories, brands, units] = await Promise.all([
    listProducts(ctx.supabase, { organizationId: ctx.organization.id, pageSize: 50 }),
    listCategories(ctx.supabase, ctx.organization.id),
    listBrands(ctx.supabase, ctx.organization.id),
    listUnits(ctx.supabase, ctx.organization.id),
  ]);

  return (
    <ProductsClient
      initialProducts={productsRes.items as never}
      total={productsRes.total}
      categories={categories}
      brands={brands}
      units={units}
      openCreateInitially={sp.new === '1'}
    />
  );
}
