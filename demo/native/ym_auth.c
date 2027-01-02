/* ym_auth.c — 引脉 原生认证核心（C）
 * 功能：
 *   hash   <pw> <salt_hex> [iters]              → PBKDF2-HMAC-SHA256 32字节 hex
 *   verify <pw> <salt_hex> <hash_hex> [iters]   → 匹配返回 0，否则 1
 *   seal   <text> <key>                         → 调 Fortran 的 RC4 流，输出 hex
 *   open   <hex>  <key>                         → 解密回明文
 *   selftest                                    → 自检打印
 * 依赖：Windows BCrypt（系统自带）做 PBKDF2；ym_rc4.f90（Fortran）做加密流。
 */
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <bcrypt.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Fortran 侧（bind(C, name="ym_rc4")） */
extern void ym_rc4(int n, const char *key, int klen, const char *inbuf, char *outbuf);

static int hexval(int c){
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}
static int unhex(const char *s, unsigned char *out, int cap){
    size_t n = strlen(s), i;
    if (n % 2 || (int)(n / 2) > cap) return -1;
    for (i = 0; i < n / 2; i++){
        int a = hexval((unsigned char)s[2*i]), b = hexval((unsigned char)s[2*i+1]);
        if (a < 0 || b < 0) return -1;
        out[i] = (unsigned char)((a << 4) | b);
    }
    return (int)(n / 2);
}
static void tohex(const unsigned char *b, int n, char *out){
    static const char *H = "0123456789abcdef";
    int i;
    for (i = 0; i < n; i++){ out[2*i] = H[b[i] >> 4]; out[2*i+1] = H[b[i] & 15]; }
    out[2*n] = 0;
}

static char *read_stdin_all(void){
    size_t cap = 65536, n = 0, r;
    char *b = (char *)malloc(cap);
    if (!b) return NULL;
    for (;;){
        if (n + 2 >= cap){ cap *= 2; char *nb = (char *)realloc(b, cap); if (!nb){ free(b); return NULL; } b = nb; }
        r = fread(b + n, 1, cap - n - 1, stdin);
        if (r == 0) break;
        n += r;
    }
    b[n] = 0;
    return b;
}

static int pbkdf2_sha256(const unsigned char *pw, int pwlen,
                         const unsigned char *salt, int saltlen,
                         unsigned long long iters,
                         unsigned char *out, int outlen){
    BCRYPT_ALG_HANDLE h = NULL;
    NTSTATUS st = BCryptOpenAlgorithmProvider(&h, BCRYPT_SHA256_ALGORITHM, NULL, BCRYPT_ALG_HANDLE_HMAC_FLAG);
    if (st < 0) return -1;
    st = BCryptDeriveKeyPBKDF2(h, (PUCHAR)pw, (ULONG)pwlen, (PUCHAR)salt, (ULONG)saltlen,
                               iters, (PUCHAR)out, (ULONG)outlen, 0);
    BCryptCloseAlgorithmProvider(h, 0);
    return st >= 0 ? 0 : -1;
}

static char *w2u(const wchar_t *w){
    int n = WideCharToMultiByte(CP_UTF8, 0, w, -1, NULL, 0, NULL, NULL);
    char *b;
    if (n <= 0) return NULL;
    b = (char *)malloc((size_t)n);
    if (!b) return NULL;
    WideCharToMultiByte(CP_UTF8, 0, w, -1, b, n, NULL, NULL);
    return b;
}

int wmain(int argc, wchar_t **argv){
    char *a[8]; int i;
    if (argc < 2){ printf("usage: ym_auth hash|verify|seal|open|selftest ...\n"); return 2; }
    memset(a, 0, sizeof(a));
    for (i = 0; i < argc && i < 8; i++) a[i] = w2u(argv[i]);

    if (!strcmp(a[1], "hash") && argc >= 4){
        unsigned char salt[64], out[32]; char hex[80];
        int sl = unhex(a[3], salt, sizeof(salt));
        unsigned long long it = (argc >= 5) ? (unsigned long long)atoll(a[4]) : 120000ULL;
        const char *pw = a[2];
        char pwbuf[2048];
        if (!strcmp(pw, "-")) {           /* 从标准输入读口令，避免出现在命令行里 */
            size_t L;
            if (!fgets(pwbuf, sizeof(pwbuf), stdin)) return 2;
            L = strlen(pwbuf);
            while (L && (pwbuf[L-1] == '\n' || pwbuf[L-1] == '\r')) pwbuf[--L] = 0;
            pw = pwbuf;
        }
        if (sl < 0) { fprintf(stderr, "bad salt hex\n"); return 2; }
        if (pbkdf2_sha256((const unsigned char *)pw, (int)strlen(pw), salt, sl, it, out, 32) != 0){
            fprintf(stderr, "pbkdf2 failed\n"); return 1;
        }
        tohex(out, 32, hex);
        printf("%s\n", hex);
        return 0;
    }
    if (!strcmp(a[1], "verify") && argc >= 5){
        unsigned char salt[64], out[32]; char hex[80];
        int sl = unhex(a[3], salt, sizeof(salt));
        unsigned long long it = (argc >= 6) ? (unsigned long long)atoll(a[5]) : 120000ULL;
        const char *pw = a[2];
        char pwbuf[2048];
        if (!strcmp(pw, "-")) {
            size_t L;
            if (!fgets(pwbuf, sizeof(pwbuf), stdin)) return 2;
            L = strlen(pwbuf);
            while (L && (pwbuf[L-1] == '\n' || pwbuf[L-1] == '\r')) pwbuf[--L] = 0;
            pw = pwbuf;
        }
        if (sl < 0) return 2;
        if (pbkdf2_sha256((const unsigned char *)pw, (int)strlen(pw), salt, sl, it, out, 32) != 0) return 1;
        tohex(out, 32, hex);
        return (strcmp(hex, a[4]) == 0) ? 0 : 1;
    }
    if (!strcmp(a[1], "seal") && argc >= 4){
        const char *txt = a[2], *key = a[3];
        char *sbuf = NULL;
        if (!strcmp(txt, "-") || !strcmp(key, "-")){   /* stdin：第一行 key，余下正文；不在命令行里暴露 */
            char *nl;
            sbuf = read_stdin_all();
            if (!sbuf) return 1;
            nl = strchr(sbuf, '\n');
            if (!nl){ free(sbuf); return 1; }
            *nl = 0;
            key = sbuf; txt = nl + 1;
        }
        int n = (int)strlen(txt), kl = (int)strlen(key);
        char *out = (char *)malloc((size_t)n + 1);
        char *hex = (char *)malloc((size_t)n * 2 + 2);
        if (!out || !hex) return 1;
        ym_rc4(n, key, kl, txt, out);
        tohex((const unsigned char *)out, n, hex);
        printf("%s\n", hex);
        return 0;
    }
    if (!strcmp(a[1], "open") && argc >= 4){
        const char *hx = a[2], *key = a[3];
        char *sbuf = NULL;
        if (!strcmp(hx, "-") || !strcmp(key, "-")){
            char *nl;
            sbuf = read_stdin_all();
            if (!sbuf) return 1;
            nl = strchr(sbuf, '\n');
            if (!nl){ free(sbuf); return 1; }
            *nl = 0;
            key = sbuf; hx = nl + 1;
            while (*hx == '\n' || *hx == '\r') hx++;
        }
        int n = (int)(strlen(hx) / 2);
        unsigned char *buf = (unsigned char *)malloc((size_t)n + 1);
        char *out = (char *)malloc((size_t)n + 1);
        if (!buf || !out) return 1;
        if (unhex(hx, buf, n + 1) < 0) return 2;
        ym_rc4(n, key, (int)strlen(key), (const char *)buf, out);
        out[n] = 0;
        printf("%s\n", out);
        return 0;
    }

    if (!strcmp(a[1], "selftest")){
        unsigned char salt[4] = {0x73,0x61,0x6c,0x74}, out[32]; char hex[80];
        pbkdf2_sha256((const unsigned char *)"password", 8, salt, 4, 1, out, 32);
        tohex(out, 32, hex);
        printf("pbkdf2_c1 %s\n", hex);
        {
            char enc[64], dec[64];
            const char *msg = "hello引脉", *key = "k3y";
            ym_rc4((int)strlen(msg), key, 3, msg, enc);
            ym_rc4((int)strlen(msg), key, 3, enc, dec);
            dec[strlen(msg)] = 0;
            printf("rc4_roundtrip %s\n", strcmp(dec, msg) == 0 ? "ok" : "FAIL");
        }
        return 0;
    }
    printf("unknown command\n");
    return 2;
}
