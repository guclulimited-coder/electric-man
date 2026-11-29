# SantiyeX DWG çevirici kutusu: LibreDWG (GPLv3, https://github.com/LibreDWG/libredwg) yerli dwg2dxf + Node sunucusu
FROM debian:bookworm-slim AS derle
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends build-essential ca-certificates curl xz-utils pkg-config > /dev/null
ARG SURUM=0.13.3
RUN curl -fsSL https://ftp.gnu.org/gnu/libredwg/libredwg-${SURUM}.tar.xz | tar xJ && cd libredwg-${SURUM} \
 && ./configure --disable-shared --enable-static --disable-bindings --disable-python --disable-docs --disable-werror CFLAGS="-O2" > /dev/null \
 && make -j"$(nproc)" -C src > /dev/null && make -C programs dwg2dxf > /dev/null && install -m755 programs/dwg2dxf /usr/local/bin/dwg2dxf

FROM node:22-bookworm-slim
COPY --from=derle /usr/local/bin/dwg2dxf /usr/local/bin/dwg2dxf
WORKDIR /app
COPY sunucu.mjs dxf.mjs cikti.mjs ./
EXPOSE 8080
CMD ["node", "--max-old-space-size=3500", "sunucu.mjs"]
