-- Revoke anon/public execution on SECURITY DEFINER RPCs; allow authenticated and service_role only

revoke execute on function public.create_organization_with_owner(text, text, text, text, text) from public, anon;
grant execute on function public.create_organization_with_owner(text, text, text, text, text) to authenticated, service_role;

revoke execute on function public.accept_organization_invitation(text) from public, anon;
grant execute on function public.accept_organization_invitation(text) to authenticated, service_role;

revoke execute on function public.next_document_number(uuid, text, text) from public, anon;
grant execute on function public.next_document_number(uuid, text, text) to authenticated, service_role;

revoke execute on function public.post_stock_movement(uuid, uuid, uuid, uuid, text, numeric, numeric, text, uuid, text, text, boolean) from public, anon;
grant execute on function public.post_stock_movement(uuid, uuid, uuid, uuid, text, numeric, numeric, text, uuid, text, text, boolean) to authenticated, service_role;
