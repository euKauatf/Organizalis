# Monta a partir da raiz do repositório: docker build -f servidor/Dockerfile .
FROM node:24-trixie-slim AS paginas
WORKDIR /fonte/app
COPY app/package.json app/package-lock.json ./
RUN npm ci
COPY app ./
# A versão do site muda junto com as regras de segurança, que ficam neste arquivo.
COPY servidor/src/site.rs /fonte/servidor/src/site.rs
RUN npm run build:site

FROM rust:1.100-slim-trixie AS programa
WORKDIR /fonte
COPY api api
COPY nucleo nucleo
COPY servidor servidor
RUN cargo build --release --locked --manifest-path servidor/Cargo.toml

FROM debian:trixie-slim
COPY --from=programa /fonte/servidor/target/release/servidor /usr/local/bin/servidor
COPY --from=paginas /fonte/app/dist-site /paginas
ENV ORGANIZALIS_PAGINAS=/paginas \
    ORGANIZALIS_ESCUTAR=0.0.0.0
USER nobody
CMD ["servidor"]
