FROM node:24.24.0-trixie-slim
ENV NODE_ENV=production
# ADD abre o pacote sozinho.
ADD --chown=node:node app.tar.gz /app/
WORKDIR /app
USER node
CMD ["node", "iniciar.mjs"]
