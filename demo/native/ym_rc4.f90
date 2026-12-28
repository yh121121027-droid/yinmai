! ym_rc4.f90 —— 引脉 原生加密流（Fortran，RC4）
! C 侧通过 bind(C, name="ym_rc4") 调用；对 n 字节做流式异或，同密钥同长度可逆。
subroutine ym_rc4(n, key, klen, inbuf, outbuf) bind(C, name="ym_rc4")
  use iso_c_binding
  implicit none
  integer(c_int), value :: n, klen
  character(kind=c_char), intent(in)  :: key(*)
  character(kind=c_char), intent(in)  :: inbuf(*)
  character(kind=c_char), intent(out) :: outbuf(*)

  integer :: s(0:255)
  integer :: i, j, t, k, idx

  do i = 0, 255
    s(i) = i
  end do

  j = 0
  do i = 0, 255
    k = iachar(key(mod(i, klen) + 1))
    j = mod(j + s(i) + k, 256)
    t = s(i); s(i) = s(j); s(j) = t
  end do

  i = 0
  j = 0
  do idx = 1, n
    i = mod(i + 1, 256)
    j = mod(j + s(i), 256)
    t = s(i); s(i) = s(j); s(j) = t
    t = mod(s(i) + s(j), 256)
    outbuf(idx) = char(ieor(iachar(inbuf(idx)), s(t)))
  end do
end subroutine ym_rc4
