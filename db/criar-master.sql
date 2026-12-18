-- Cria (ou atualiza) o Administrador Master direto no banco.
-- Troque o login, o e-mail e a senha abaixo antes de rodar.
-- Usa pgcrypto para gerar o hash bcrypt, que o app aceita.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
SET search_path TO escala5x2, public;

INSERT INTO usuarios (nome, login, email, senha_hash, papel)
VALUES ('Eric Filipe', 'eric', 'troque@exemplo.com', crypt('TROQUE-ESTA-SENHA', gen_salt('bf', 10)), 'master')
ON CONFLICT ((lower(login))) DO UPDATE
  SET senha_hash = EXCLUDED.senha_hash, papel = 'master', ativo = TRUE, trocar_senha = FALSE, email = EXCLUDED.email;
