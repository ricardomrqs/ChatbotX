# O programa que transforma áudio em texto roda neste computador; nada é enviado para fora.
# Fica em uma etapa própria para ser baixado só uma vez, e não a cada atualização.
FROM alpine:3.23 AS modelo
ADD --checksum=sha256:45894326b0394a80b928be7f80dad937e94275acd0ebbd8de356c95f4d539f9d https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2 /m.tbz
RUN mkdir /modelo && tar xjf /m.tbz -C /modelo --strip-components=1 && rm -rf /m.tbz /modelo/test_wavs && chmod -R a+rX /modelo

FROM node:24.24.0-trixie-slim
ENV NODE_ENV=production
COPY --from=mwader/static-ffmpeg:8.0.1@sha256:252705ff88532fa338e7065c21792756552f8fe7c212f84bc503d3c340689594 /ffmpeg /ffprobe /usr/local/bin/
COPY --from=modelo /modelo /modelo
# ADD abre o pacote sozinho.
ADD --chown=node:node app.tar.gz /app/
# As perguntas e os textos do escritório vêm à parte, para mudar sem refazer o pacote.
COPY --chown=node:node escritorio/ /app/escritorio/
WORKDIR /app
USER node
CMD ["node", "iniciar.mjs"]
