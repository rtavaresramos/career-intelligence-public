import { lookup } from 'node:dns';
import { get } from 'node:https';
import { BlockList, isIPv4 } from 'node:net';

const API_HOSTS = new Set(['boards-api.greenhouse.io', 'api.lever.co', 'api.eu.lever.co', 'api.ashbyhq.com']);
const MAX_BYTES = 2 * 1024 * 1024;
const DEADLINE_MS = 4_000;
const nonPublicAddresses = new BlockList();

for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
]) {
  nonPublicAddresses.addSubnet(network, prefix, 'ipv4');
}

function checkedLookup(resolve) {
  return (hostname, _options, callback) => {
    resolve(hostname, { family: 4, all: true }, (error, records) => {
      if (error || !records?.length || records.some(({ address }) =>
        !isIPv4(address) || nonPublicAddresses.check(address, 'ipv4'))) {
        callback(new Error('DISCOVERY_DNS_REJECTED'));
        return;
      }
      callback(null, records[0].address, 4);
    });
  };
}

export function createDiscoveryJsonClient({ request = get, resolve = lookup, deadlineMs = DEADLINE_MS, hosts = API_HOSTS, headers = {} } = {}) {
  return async (target, signal) => {
    const url = new URL(target);
    if (url.protocol !== 'https:' || !hosts.has(url.hostname) || url.port || url.username || url.password) {
      throw new Error('DISCOVERY_URL_REJECTED');
    }
    const deadline = AbortSignal.timeout(deadlineMs);
    const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
    requestSignal.throwIfAborted();
    return new Promise((resolveResponse, rejectResponse) => {
      // Dial the checked DNS result once, with the original hostname retained for TLS verification.
      const outgoing = request(url, {
        agent: false,
        rejectUnauthorized: true,
        family: 4,
        autoSelectFamily: false,
        lookup: checkedLookup(resolve),
        signal: requestSignal,
        headers: { accept: 'application/json', 'accept-encoding': 'identity', ...headers },
      }, async (response) => {
        try {
          if (response.statusCode !== 200) throw new Error('DISCOVERY_HTTP_STATUS');
          if (String(response.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase() !== 'application/json') {
            throw new Error('DISCOVERY_HTTP_CONTENT_TYPE');
          }
          if (response.headers['content-encoding'] && response.headers['content-encoding'] !== 'identity') {
            throw new Error('DISCOVERY_HTTP_ENCODING');
          }
          if (Number(response.headers['content-length']) > MAX_BYTES) throw new Error('DISCOVERY_HTTP_SIZE');
          let bytes = 0;
          const chunks = [];
          for await (const chunk of response) {
            bytes += chunk.length;
            if (bytes > MAX_BYTES) throw new Error('DISCOVERY_HTTP_SIZE');
            chunks.push(chunk);
          }
          resolveResponse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch (error) {
          response.destroy();
          rejectResponse(error);
        }
      });
      outgoing.once('error', rejectResponse);
    });
  };
}
