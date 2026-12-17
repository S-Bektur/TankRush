FROM node:24-alpine
WORKDIR /game
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0
COPY --chown=node:node server/ ./server/
COPY --chown=node:node shared/ ./shared/
COPY --chown=node:node client/ ./client/
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=8s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok ? 0 : 1)).catch(()=>process.exit(1))"
CMD ["node","server/server.mjs"]
