-- Escala 5x2 · esquema do banco (PostgreSQL). Pode rodar várias vezes.
-- O app cria o schema escala5x2 e roda isto dentro dele (SET search_path).

CREATE TABLE IF NOT EXISTS config (
  chave TEXT PRIMARY KEY,
  valor JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS funcionarios (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  turma CHAR(1) NOT NULL CHECK (turma IN ('A','B')),
  folga_fixa SMALLINT NOT NULL CHECK (folga_fixa BETWEEN 1 AND 6), -- 1=segunda … 6=sábado
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS usuarios (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  login TEXT NOT NULL,
  email TEXT,
  senha_hash TEXT NOT NULL,
  papel TEXT NOT NULL CHECK (papel IN ('master','gestor','funcionario')),
  funcionario_id INT REFERENCES funcionarios(id) ON DELETE SET NULL,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_login_uq ON usuarios (lower(login));
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_email_uq ON usuarios (lower(email)) WHERE email IS NOT NULL AND email <> '';

CREATE TABLE IF NOT EXISTS feriados (
  data DATE PRIMARY KEY,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'nacional'
);

CREATE TABLE IF NOT EXISTS vesperas (
  data DATE PRIMARY KEY,
  nome TEXT NOT NULL,
  turma CHAR(1) CHECK (turma IN ('A','B'))
);

CREATE TABLE IF NOT EXISTS feriado_escolhas (
  funcionario_id INT NOT NULL REFERENCES funcionarios(id) ON DELETE CASCADE,
  data DATE NOT NULL,
  vai BOOLEAN NOT NULL,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (funcionario_id, data)
);

-- Ajustes de um dia (vêm das trocas aprovadas): status T/F e/ou horário.
CREATE TABLE IF NOT EXISTS ajustes (
  funcionario_id INT NOT NULL REFERENCES funcionarios(id) ON DELETE CASCADE,
  data DATE NOT NULL,
  status CHAR(1) CHECK (status IN ('T','F')),
  ini TEXT,
  fim TEXT,
  troca_id INT,
  PRIMARY KEY (funcionario_id, data)
);

CREATE TABLE IF NOT EXISTS trocas (
  id SERIAL PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('folga','domingo','horario')),
  de_id INT NOT NULL REFERENCES funcionarios(id) ON DELETE CASCADE,
  para_id INT REFERENCES funcionarios(id) ON DELETE CASCADE,
  dia_folga DATE,
  dia_cobre DATE,
  dia DATE,
  ini TEXT,
  fim TEXT,
  obs TEXT,
  etapa TEXT NOT NULL CHECK (etapa IN ('colega','gestor','ok','recusada','cancelada')),
  recusada_por TEXT,
  criada_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizada_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trocas_etapa_idx ON trocas (etapa);

-- Regras iniciais (só entram se ainda não existirem)
INSERT INTO config (chave, valor) VALUES
  ('escala', '{"referencia":"2026-12-14","turma_domingo_par":"A","horarios":{"A":["10:00","16:00"],"B":["16:00","22:00"],"especial":["14:00","20:00"]},"cobertura_min_turma":1}')
ON CONFLICT (chave) DO NOTHING;

-- Feriados nacionais, de Sergipe e de Aracaju (municipais "a confirmar" devem ser conferidos com a prefeitura)
INSERT INTO feriados (data, nome, tipo) VALUES
  ('2026-12-25','Natal','nacional'),
  ('2027-01-01','Confraternização Universal','nacional'),
  ('2027-02-08','Carnaval','ponto facultativo'),
  ('2027-02-09','Carnaval','ponto facultativo'),
  ('2027-03-17','Aniversário de Aracaju','municipal'),
  ('2027-03-26','Sexta-feira Santa','nacional'),
  ('2027-04-21','Tiradentes','nacional'),
  ('2027-05-01','Dia do Trabalho','nacional'),
  ('2027-05-27','Corpus Christi','municipal, a confirmar'),
  ('2027-06-24','São João','municipal, a confirmar'),
  ('2027-07-08','Emancipação Política de Sergipe','estadual'),
  ('2027-09-07','Independência','nacional'),
  ('2027-10-12','Nossa Senhora Aparecida','nacional'),
  ('2027-11-02','Finados','nacional'),
  ('2027-11-15','Proclamação da República','nacional'),
  ('2027-11-20','Consciência Negra','nacional'),
  ('2027-12-08','Nossa Senhora da Conceição','municipal'),
  ('2027-12-25','Natal','nacional')
ON CONFLICT (data) DO NOTHING;

INSERT INTO vesperas (data, nome) VALUES
  ('2026-12-24','Véspera de Natal'),
  ('2026-12-31','Véspera de Ano Novo'),
  ('2027-12-24','Véspera de Natal'),
  ('2027-12-31','Véspera de Ano Novo')
ON CONFLICT (data) DO NOTHING;
