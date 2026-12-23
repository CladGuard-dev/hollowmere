"""Point a database URL at a local proxy, keeping its user, password, name and options."""
import sys
from urllib.parse import urlsplit, urlunsplit

url = urlsplit(sys.argv[1])
login = url.netloc.rpartition('@')[0]
print(urlunsplit(url._replace(netloc=f'{login}@127.0.0.1:{sys.argv[2]}')))
