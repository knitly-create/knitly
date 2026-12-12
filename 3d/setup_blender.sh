apt-get update -qq && apt-get install -y -qq blender > /dev/null
if [ ! -x /opt/oidn/bin/oidnDenoise ]; then
  mkdir -p /opt/oidn && curl -sL https://github.com/RenderKit/oidn/releases/download/v2.3.3/oidn-2.3.3.x86_64.linux.tar.gz | tar xz -C /opt/oidn --strip-components=1
fi
ln -sf /opt/oidn/bin/oidnDenoise /usr/local/bin/oidnDenoise
