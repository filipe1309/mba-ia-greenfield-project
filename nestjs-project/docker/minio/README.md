# MinIO local — receita pinada da Fase03

## Build e confiança

[Dockerfile](Dockerfile) usa Debian bookworm-slim por digest e builds nativos Linux ARM64. [apt-snapshot.sh](apt-snapshot.sh) usa exclusivamente snapshot20261129T000000Z com versões raiz exatas e confiança no keyring da base. Como a base não contém CA bundle, a aquisição inicial por HTTP é autenticada pela cadeia assinada apt; após instalar ca-certificates autenticado, a fonte passa a HTTPS. Não se usa trusted=yes, pacote sem assinatura, repositório rolling ou downgrade corretivo.

São retidos InRelease assinado, Release, índice Packages completo verificado contra o Release, keyring/hash, versões e registros/hashes de todos os debs baixados, para builder e runtime. APT autentica os índices e hashes de pacotes, não autoria individual de cada deb.

[build-minio.sh](build-minio.sh) verifica archives Go1.24.8/MinIO do commit9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a e manifests go.mod/go.sum pinados. Usa toolchain local, sumdb habilitado, mod verify/readonly, sem geração/tidy/auto-upgrade; ldflags de release fixos, paths fixos e dois jobs de compilação. Hashes/manifestos/fontes/licença/COMPLIANCE ficam na imagem. É build próprio local, não binário oficial assinado; HTTPS+hash não é autoria PGP. AGPL local autorizado, sem promessa de manutenção ou segurança.

Executar as tasks `backend: SI-03.2 MinIO verified build 1` e `backend: SI-03.2 MinIO verified build 2` em sequência. Comparar binário, closure/inputs e IDs de imagem antes de usar a tag local. IDs de imagem podem diferir por timestamps/metadados de build; divergência de binário ou closure requer investigação, não aceite silencioso. Não interpretar build iniciado como build concluído.

### Comparação executada em2026-11-30

- Build1: sha256:630301cbbe571893e0424c07a3ff114b443c2edef2a8714c302f7b2b63a9bd25, 412753137bytes, Created01:40:02.887151509Z.
- Build2: sha256:37da9c8b02f1baf8fa9e2ea560998fb9ab2f18e797d457d0bf5e36a2e8786642, 412753138bytes, Created01:43:54.924368672Z.
- Ambos binários: SHA256 b3e3158632f087073507386e376d6ac3457bf87c8cb5a2f96e729be565774042; manifests de módulos/ldflags/buildinfo e closure APT builder/runtime idênticos.
- Única diferença nos manifests retidos: GOGCCFLAGS em go-env captura diretório temporário aleatório /tmp/go-build438893870 versus /tmp/go-build2716704657. CGO_ENABLED=0/trimpath e hash do executável idêntico; o segundo texto tem um byte adicional. Imagens também têm timestamps diferentes. Evidência bruta preservada; não se afirma igualdade byte-a-byte das imagens nem comparação exaustiva de todos os timestamps internos.
- Divergência revisada e aceita como metadado, sem alterar pins/rebuild. A tag phase03-local seleciona explicitamente build1. Assinaturas InRelease retidas revalidadas com gpgv. Isso não qualifica multipart/browser/10GB.

## Runtime e dados

- Configurar access/secret keys e origens na configuração local; [start-minio.sh](start-minio.sh) rejeita credentials ausentes em vez de usar minioadmin. Nenhum segredo é fornecido como default no exemplo versionado.
- A task de infraestrutura **de teste local** usa credentials fictícias explícitas, bind de porta em127.0.0.1 e bucket streamtube-test. Não utilizar essas credentials em ambiente externo/produção.
- API mantém CMD tail sem servidor; caps512MiB/0,5CPU. MinIO1GiB/1CPU. Redis256MiB/0,25CPU/maxmemory96MiB/noeviction/AOF everysec. Redis não publica porta no host. Não se alteram db/mailpit ou configurações globais Docker Desktop.
- [bootstrap-smoke.mjs](bootstrap-smoke.mjs) cria somente bucket vazio, verifica HEAD autenticado, policy ausente e GET anônimo403. Não é prova de multipart/checksum/Range/CORS nem upload de fixture; essas integrações pertencem aos SIs seguintes.

## Bind mounts opt-in

O usuário solicitou criação deliberada de data/minio, data/scratch e data/fixtures na raiz do repositório. A raiz data está ignorada no Git. Essa autorização não torna o preflight/Compose criadores automáticos de origens nem autoriza migração.

Definir as três variáveis PHASE03_*_HOST_DIR para diretórios existentes, canônicos, distintos e não sobrepostos sob /Users. [preflight-mounts.sh](preflight-mounts.sh) recusa caminhos ausentes/symlinks/overlap, troca de bind anterior e volume MinIO herdado populado. Não limpa/migra dados. A task `backend: SI-03.2 local test infrastructure` exige esse preflight antes do startup.

[Override](../../compose.phase03.bind.yaml) usa long syntax/create_host_path:false. Perfil técnico de probe verifica UID1000, escrita/leitura/seek com arquivo temporário próprio e cleanup; não toca objetos existentes. Scratch/fixtures são provados no probe; bindings dos serviços worker/test reais serão anexados quando esses serviços forem implementados.

Host e container reportam device/free space, sem somar capacidades repetidas. Se os três diretórios compartilham filesystem, aplicar uma única margem/reserva por device_group; espaço host não comprova espaço overlay/named volumes da VM. A criação de diretórios e um probe4KiB **não** reservam nem comprovam capacidade para o benchmark real10GB.
