FROM alpine:3.20

RUN apk add --no-cache jq

COPY --from=dxflrs/garage:v1.0.1 /garage /garage
COPY bootstrap.sh /bootstrap.sh

RUN chmod +x /bootstrap.sh /garage

ENTRYPOINT ["/bin/sh", "/bootstrap.sh"]
