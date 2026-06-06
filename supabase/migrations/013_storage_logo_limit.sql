-- =============================================================================
-- UstaFlow — Migración 013: Aumentar límite de logo a 5 MB
-- =============================================================================
-- OBJETIVO:
--   Subir el `file_size_limit` del bucket `branding` de 2 MB a 5 MB para
--   coincidir con la validación del cliente (`LOGO_MAX_BYTES`).
--   Idempotente.
-- =============================================================================

do $$
begin
  if exists (select 1 from storage.buckets where id = 'branding') then
    update storage.buckets
      set file_size_limit = 5 * 1024 * 1024  -- 5 MB
      where id = 'branding';
  else
    -- Si por alguna razón el bucket aún no existe (no se ejecutó 009),
    -- crearlo con el límite actualizado.
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'branding',
      'branding',
      true,
      5 * 1024 * 1024,
      array['image/png','image/jpeg','image/webp','image/svg+xml']
    );
  end if;
end $$;

-- =============================================================================
-- FIN migración 013
-- =============================================================================
