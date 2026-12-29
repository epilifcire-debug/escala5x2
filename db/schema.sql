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
-- Muda quando a senha é trocada ou redefinida: as sessões antigas deixam de valer.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS sessao_v INT NOT NULL DEFAULT 0;
-- Senha provisória (redefinida pelo Admin Master): a pessoa precisa criar uma senha nova antes de usar o app.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS trocar_senha BOOLEAN NOT NULL DEFAULT FALSE;
-- Regra da empresa: duas pessoas não folgam no mesmo dia (folgas de segunda a quinta).
-- Antes do índice: se já houver folga repetida ou fora de segunda a quinta, redistribui de segunda a quinta
-- (turma A primeiro). Quem passar de 4 pessoas ativas sai da escala até a gestão ajustar.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM funcionarios WHERE ativo GROUP BY folga_fixa HAVING count(*) > 1)
     OR EXISTS (SELECT 1 FROM funcionarios WHERE ativo AND folga_fixa > 4) THEN
    WITH r AS (SELECT id, row_number() OVER (ORDER BY turma, folga_fixa, id) AS rn FROM funcionarios WHERE ativo)
    UPDATE funcionarios f SET ativo = FALSE FROM r WHERE f.id = r.id AND r.rn > 4;
    WITH r AS (SELECT id, row_number() OVER (ORDER BY turma, folga_fixa, id) AS rn FROM funcionarios WHERE ativo)
    UPDATE funcionarios f SET folga_fixa = r.rn FROM r WHERE f.id = r.id;
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS funcionarios_folga_uq ON funcionarios (folga_fixa) WHERE ativo;
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_login_uq ON usuarios (lower(login));
CREATE UNIQUE INDEX IF NOT EXISTS usuarios_email_uq ON usuarios (lower(email)) WHERE email IS NOT NULL AND email <> '';

CREATE TABLE IF NOT EXISTS feriados (
  data DATE PRIMARY KEY,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'nacional'
);
-- Feriado em que a empresa não abre: ninguém trabalha e ninguém marca presença.
ALTER TABLE feriados ADD COLUMN IF NOT EXISTS fechado BOOLEAN NOT NULL DEFAULT FALSE;

-- Véspera de Natal e de Ano Novo: funciona como feriado aberto (quem quiser coloca o nome).
-- A coluna turma é da versão antiga (uma turma escolhida pela gestão) e não é mais usada.
CREATE TABLE IF NOT EXISTS vesperas (
  data DATE PRIMARY KEY,
  nome TEXT NOT NULL,
  turma CHAR(1) CHECK (turma IN ('A','B'))
);

-- Nomes na lista de quem trabalha num feriado aberto ou numa véspera.
CREATE TABLE IF NOT EXISTS feriado_escolhas (
  funcionario_id INT NOT NULL REFERENCES funcionarios(id) ON DELETE CASCADE,
  data DATE NOT NULL,
  vai BOOLEAN NOT NULL,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (funcionario_id, data)
);

-- Folga da semana de cada pessoa, mês a mês (1=segunda … 4=quinta), um dia por pessoa.
-- origem: escolha (a pessoa se candidatou), gestao (a gestão mudou) ou revezamento (o sistema completou quando o mês começou).
CREATE TABLE IF NOT EXISTS folgas_mes (
  mes CHAR(7) NOT NULL CHECK (mes ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  funcionario_id INT NOT NULL REFERENCES funcionarios(id) ON DELETE CASCADE,
  dia SMALLINT NOT NULL CHECK (dia BETWEEN 1 AND 4),
  origem TEXT NOT NULL DEFAULT 'escolha' CHECK (origem IN ('escolha','gestao','revezamento')),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (mes, funcionario_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS folgas_mes_dia_uq ON folgas_mes (mes, dia);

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

-- Férias (v0.9.0): período de uma pessoa, de inicio até fim (os dois inclusive). Nesses dias ela sai da escala.
-- cobrir: no dia em que a turma dela fica sem ninguém, alguém da outra turma faz o horário dessa turma.
-- Só acrescenta: nada do que já estava gravado muda, e apagar o período devolve a escala como era.
CREATE TABLE IF NOT EXISTS ferias (
  id SERIAL PRIMARY KEY,
  funcionario_id INT NOT NULL REFERENCES funcionarios(id) ON DELETE CASCADE,
  inicio DATE NOT NULL,
  fim DATE NOT NULL,
  cobrir BOOLEAN NOT NULL DEFAULT TRUE,
  obs TEXT,
  criado_por INT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (fim >= inicio)
);
CREATE INDEX IF NOT EXISTS ferias_func_idx ON ferias (funcionario_id, inicio);
-- v0.9.1: horário intermediário durante as férias (uma pessoa da outra turma, padrão 13:00–20:12). Só acrescenta colunas.
ALTER TABLE ferias ADD COLUMN IF NOT EXISTS intermediario_id INT REFERENCES funcionarios(id) ON DELETE SET NULL;
ALTER TABLE ferias ADD COLUMN IF NOT EXISTS inter_ini TEXT;
ALTER TABLE ferias ADD COLUMN IF NOT EXISTS inter_fim TEXT;

-- Ponto digital (v0.10.0): controle interno, sem REP-P. Só acrescenta tabelas, nada do que existe muda.
-- Uma linha por batida: tipo 0 entrada, 1 saída para o intervalo, 2 volta do intervalo, 3 saída.
-- hora: a que vale (HH:MM de Brasília). hora_original: a que o app registrou, guardada no primeiro ajuste da gestão.
-- registrado_em: instante do servidor na batida pelo app (vazio quando a gestão lançou uma batida que não existia).
CREATE TABLE IF NOT EXISTS ponto_batidas (
  id SERIAL PRIMARY KEY,
  funcionario_id INT NOT NULL REFERENCES funcionarios(id) ON DELETE CASCADE,
  data DATE NOT NULL,
  tipo SMALLINT NOT NULL CHECK (tipo BETWEEN 0 AND 3),
  hora TEXT NOT NULL CHECK (hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  origem TEXT NOT NULL DEFAULT 'app' CHECK (origem IN ('app','gestao')),
  registrado_em TIMESTAMPTZ,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  precisao INT,
  ajustado BOOLEAN NOT NULL DEFAULT FALSE,
  hora_original TEXT,
  UNIQUE (funcionario_id, data, tipo)
);
CREATE INDEX IF NOT EXISTS ponto_batidas_data_idx ON ponto_batidas (data);
-- Cada ajuste da gestão fica registrado (auditoria): de que hora para qual, por quê, quem e quando.
CREATE TABLE IF NOT EXISTS ponto_ajustes (
  id SERIAL PRIMARY KEY,
  funcionario_id INT NOT NULL REFERENCES funcionarios(id) ON DELETE CASCADE,
  data DATE NOT NULL,
  tipo SMALLINT NOT NULL CHECK (tipo BETWEEN 0 AND 3),
  de TEXT,
  para TEXT NOT NULL,
  justificativa TEXT NOT NULL CHECK (length(trim(justificativa)) >= 5),
  feito_por INT REFERENCES usuarios(id) ON DELETE SET NULL,
  feito_por_nome TEXT,
  feito_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ponto_ajustes_data_idx ON ponto_ajustes (data, funcionario_id);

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

-- Feriados de Aracaju (nacionais, estadual, municipais e pontos facultativos), lista passada pela gestão.
-- Entra uma vez só (marca 'feriados_2027' em config), para a gestão poder remover ou editar depois sem a lista voltar.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM config WHERE chave = 'feriados_2027') THEN
    DELETE FROM feriados WHERE data BETWEEN '2026-12-01' AND '2027-12-31';
    INSERT INTO feriados (data, nome, tipo, fechado) VALUES
      ('2026-12-25','Natal','nacional',TRUE),
      ('2027-01-01','Confraternização Universal','nacional',TRUE),
      ('2027-02-08','Segunda de Carnaval','ponto facultativo',FALSE),
      ('2027-02-09','Carnaval','ponto facultativo',FALSE),
      ('2027-02-10','Quarta-feira de Cinzas','ponto facultativo',FALSE),
      ('2027-03-17','Aniversário de Aracaju','municipal',FALSE),
      ('2027-03-26','Sexta-feira Santa','nacional',FALSE),
      ('2027-04-21','Tiradentes','nacional',FALSE),
      ('2027-05-01','Dia do Trabalho','nacional',FALSE),
      ('2027-05-27','Corpus Christi','municipal',FALSE),
      ('2027-06-24','São João','municipal',FALSE),
      ('2027-07-08','Emancipação Política de Sergipe','estadual',FALSE),
      ('2027-09-07','Independência do Brasil','nacional',FALSE),
      ('2027-10-12','Nossa Senhora Aparecida','nacional',FALSE),
      ('2027-11-02','Finados','nacional',FALSE),
      ('2027-11-15','Proclamação da República','nacional',FALSE),
      ('2027-11-20','Consciência Negra','nacional',FALSE),
      ('2027-12-25','Natal','nacional',TRUE)
    ON CONFLICT (data) DO UPDATE SET nome = EXCLUDED.nome, tipo = EXCLUDED.tipo, fechado = EXCLUDED.fechado;
    DELETE FROM feriado_escolhas e WHERE NOT EXISTS (SELECT 1 FROM feriados f WHERE f.data = e.data);
    INSERT INTO config (chave, valor) VALUES ('feriados_2027', '{"aplicado":true}');
  END IF;
END $$;

-- Categorias: feriado nacional começa com a empresa fechada; local (estadual, municipal,
-- ponto facultativo) abre com uma turma. Aplicado uma vez só; depois a gestão marca cada data.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM config WHERE chave = 'feriados_categorias') THEN
    UPDATE feriados SET fechado = (lower(trim(tipo)) = 'nacional');
    DELETE FROM feriado_escolhas e USING feriados f WHERE f.data = e.data AND f.fechado;
    DELETE FROM feriado_escolhas WHERE NOT vai;
    INSERT INTO config (chave, valor) VALUES ('feriados_categorias', '{"aplicado":true}');
  END IF;
END $$;

-- v0.10.1 (decisão do Eric em 20/12/2026): a escala volta a não ter a hora do almoço. A mudança de 21/12/2026 volta para
-- turma A 10:00–17:12 / turma B 14:48–22:00 e o texto do motivo (intervalo de 1 hora pela CLT) sai do aviso e das folhas.
-- Desfaz o que a v0.10.0 gravou (marca 'horario_intervalo_1h'). Roda uma vez só (marca em config) e só troca o que ainda está
-- com o horário da v0.10.0, para não desfazer uma mudança que a gestão já tenha feito à mão em Equipe. Os dias até 20/12 não mudam.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM config WHERE chave = 'horario_sem_almoco') THEN
    UPDATE config SET valor = jsonb_set(valor, '{periodos_horario}', (
      SELECT COALESCE(jsonb_agg(
        CASE WHEN p->>'desde' = '2026-12-21' THEN
          (CASE WHEN p->>'motivo' LIKE 'Pela CLT (art. 71)%' THEN p - 'motivo' ELSE p END)
            || CASE WHEN p->'A' = '["10:00","18:12"]'::jsonb THEN '{"A":["10:00","17:12"]}'::jsonb ELSE '{}'::jsonb END
            || CASE WHEN p->'B' = '["13:48","22:00"]'::jsonb THEN '{"B":["14:48","22:00"]}'::jsonb ELSE '{}'::jsonb END
        ELSE p END ORDER BY ord), '[]'::jsonb)
      FROM jsonb_array_elements(valor->'periodos_horario') WITH ORDINALITY AS x(p, ord)))
    WHERE chave = 'escala' AND jsonb_typeof(valor->'periodos_horario') = 'array';
    INSERT INTO config (chave, valor) VALUES ('horario_sem_almoco', '{"aplicado":true}');
  END IF;
END $$;

INSERT INTO vesperas (data, nome) VALUES
  ('2026-12-24','Véspera de Natal'),
  ('2026-12-31','Véspera de Ano Novo'),
  ('2027-12-24','Véspera de Natal'),
  ('2027-12-31','Véspera de Ano Novo')
ON CONFLICT (data) DO NOTHING;

-- Duas etapas (Google Authenticator) para Gestão e Admin Master (v0.13.0). Ver docs/projetos/duas-etapas.md.
-- Só o servidor lê e grava. Nada aqui apaga ou transforma dado antigo.
CREATE TABLE IF NOT EXISTS duas_etapas (
  usuario_id   INT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  segredo      TEXT,                        -- cifrado no servidor (AES-256-GCM)
  segredo_novo TEXT,                        -- esperando o primeiro código; o antigo vale até lá
  novo_de      TEXT,                        -- etapa que gerou o segredo_novo (nulo: veio da Conta); outra etapa não aproveita
  ativo_em     TIMESTAMPTZ,
  ultimo_passo BIGINT NOT NULL DEFAULT 0    -- o mesmo código não vale duas vezes
);
CREATE TABLE IF NOT EXISTS codigos_reserva (
  usuario_id  INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  codigo_hash TEXT NOT NULL,
  usado_em    TIMESTAMPTZ,
  PRIMARY KEY (usuario_id, codigo_hash)
);
-- Senha certa, falta o código: vale 10 minutos, 5 erros e morre se a senha ou o acesso mudar (sessao_v).
CREATE TABLE IF NOT EXISTS etapas_pendentes (
  token_hash TEXT PRIMARY KEY,
  usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  sessao_v   INT NOT NULL,
  tipo       TEXT NOT NULL CHECK (tipo IN ('codigo','cadastrar')),
  tentativas INT NOT NULL DEFAULT 0,
  expira_em  TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS etapas_pendentes_usuario_idx ON etapas_pendentes (usuario_id);
-- Erros do código do autenticador por pessoa (limite: 10 em 15 min, 30 em 24 h).
CREATE TABLE IF NOT EXISTS tentativas_2fa (
  usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  criado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tentativas_2fa_idx ON tentativas_2fa (usuario_id, criado_em);
