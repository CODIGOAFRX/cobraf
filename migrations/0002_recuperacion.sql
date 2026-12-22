-- SHA-256 del código de recuperación. El código sólo se enseña una vez, al crearlo.
ALTER TABLE users ADD COLUMN recovery_hash TEXT;
