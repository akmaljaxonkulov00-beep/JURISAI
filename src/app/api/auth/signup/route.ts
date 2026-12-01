import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase-admin'
import { resolvePlatformRole, type PlatformRole } from '@/lib/roles'

/**
 * POST /api/auth/signup
 *
 * Real Supabase ro'yxatdan o'tish va rollarni ajratish:
 * - citizen: Fuqaro
 * - student: Umumiy talaba
 * - advocate: Litsenziyali advokat (litsenziya ma'lumotlari majburiy)
 * - law_student: Advokat bo'lmoqchi bo'lgan talaba (MAXSUS PAROL majburiy)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      name,
      email,
      password,
      role: requestedRole,
      licenseNumber,
      barAssociation,
      specialties,
      phone,
      city,
      specialCode,
      university,
    } = body

    const cleanName = String(name || '').trim()
    const cleanEmail = String(email || '').toLowerCase().trim()

    if (!cleanName || !cleanEmail || !password) {
      return NextResponse.json({ error: 'Ism, email va parol kiritilishi shart' }, { status: 400 })
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: "To'g'ri email manzilini kiriting" }, { status: 400 })
    }

    if (String(password).length < 6) {
      return NextResponse.json({ error: 'Parol kamida 6 ta belgidan iborat bo‘lishi kerak' }, { status: 400 })
    }

    const cleanPhone = (phone || '').trim()
    const cleanCity = (city || '').trim()

    let validatedRole: PlatformRole = resolvePlatformRole(requestedRole)
    if (validatedRole === 'admin') {
      validatedRole = 'student' // Admin faqat tizim ichida beriladi
    }

    const admin = getSupabaseAdmin()

    // ── 0. Bitta email bilan faqat 1 ta rolga kirish tekshiruvi ──
    const { data: existingUser } = await admin
      .from('registered_users')
      .select('id, email, role')
      .eq('email', cleanEmail)
      .maybeSingle()

    if (existingUser) {
      return NextResponse.json(
        {
          error: `Ushbu email (${cleanEmail}) allaqachon ro‘yxatdan o‘tgan. Bitta email bilan bir nechta rolga a'zo bo‘lish mumkin emas. Mavjud hisobingiz bilan tizimga kiring.`,
        },
        { status: 409 }
      )
    }

    // ── 1. FUQARO UCHUN TEKSHIRUV: Shahar/Viloyat majburiy ──
    if (validatedRole === 'citizen') {
      if (!cleanCity) {
        return NextResponse.json(
          { error: 'Fuqaro sifatida ro‘yxatdan o‘tish uchun shahar yoki viloyatingizni kiritishingiz shart.' },
          { status: 400 }
        )
      }
    }

    // ── 2. TA'LIM TALABASI UCHUN TEKSHIRUV (OTM majburiy emas, ixtiyoriy) ──
    // Talaba OTM kiritmasdan ham ro'yxatdan o'ta oladi.

    // ── 3. ADVOKAT UCHUN TEKSHIRUV: Litsenziya ma'lumotlari majburiy ──
    if (validatedRole === 'advocate') {
      if (!licenseNumber?.trim() || !barAssociation?.trim()) {
        return NextResponse.json(
          {
            error:
              'Advokat sifatida ro‘yxatdan o‘tish uchun Litsenziya raqami va Advokatlar palatasi bo‘linmasi kiritilishi shart.',
          },
          { status: 400 }
        )
      }
      if (!cleanCity) {
        return NextResponse.json(
          { error: 'Advokat faoliyat ko‘rsatadigan shahar/viloyat kiritilishi shart.' },
          { status: 400 }
        )
      }
    }

    // ── 4. ADVOKAT BO‘LMOQCHI BO‘LGAN TALABA (YOSH ADVOKAT): Maxsus parol va OTM majburiy ──
    let inviteRecord: {
      id?: string
      university?: string
      faculty?: string
      study_year?: number
      student_id_code?: string
      status?: string
    } | null = null
    if (validatedRole === 'law_student') {
      if (!university?.trim()) {
        return NextResponse.json(
          { error: 'Yuridik fakultet yoki OTM nomini kiriting.' },
          { status: 400 }
        )
      }
      const cleanCode = (specialCode || '').trim().toUpperCase()
      if (!cleanCode) {
        return NextResponse.json(
          {
            error:
              'Advokat bo‘lmoqchi bo‘lgan talabalar (Yosh advokatlar) faqat maxsus taklifnoma paroli orqali ro‘yxatdan o‘tishlari mumkin. Iltimos, maxsus parolni kiriting.',
          },
          { status: 400 }
        )
      }

      // Maxsus parolni bazadan yoki master kodlar ro'yxatidan tekshiramiz
      const { data: inv } = await admin
        .from('law_student_invitations')
        .select('*')
        .eq('invite_code', cleanCode)
        .maybeSingle()

      const MASTER_CODES = ['YOSH-ADVOKAT', 'YOSH-ADVOKAT-2026', 'NOMZOD-2026', 'ADVOKAT-NOMZOD', 'STAD-2026']
      if (inv && inv.status !== 'claimed') {
        inviteRecord = inv
      } else if (MASTER_CODES.includes(cleanCode)) {
        inviteRecord = { university: university || 'TDYU', faculty: body.faculty || 'Yurisprudensiya', study_year: body.studyYear || 3 }
      } else {
        return NextResponse.json(
          {
            error:
              'Kiritilgan maxsus taklifnoma paroli noto‘g‘ri yoki allaqachon ishlatilgan. Tekshirib qayta kiriting.',
          },
          { status: 400 }
        )
      }
    }

    // registered_users jadvalidagi role ustuni ('USER', 'ADMIN', 'SUPER_ADMIN')
    // bilan cheklangan (on_auth_user_created trigger shu maydonni yozadi).
    const { data, error } = await admin.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: true,
      user_metadata: {
        name: cleanName,
        full_name: cleanName,
        role: 'USER',
        platform_role: validatedRole,
        subscription_plan: 'free',
      },
    })

    if (error) {
      const code = (error.message || '').toLowerCase()
      if (code.includes('already registered') || code.includes('already been registered') || code.includes('already exists')) {
        return NextResponse.json({ error: "Bu email allaqachon ro'yxatdan o'tgan" }, { status: 409 })
      }
      if (code.includes('rate limit') || code.includes('rate_limit')) {
        return NextResponse.json(
          { error: "Juda ko'p urinishlar. Birozdan so'ng qayta urinib ko'ring." },
          { status: 429 }
        )
      }
      if (code.includes('password') || code.includes('6 characters')) {
        return NextResponse.json(
          { error: "Parol kamida 6 ta belgidan iborat bo'lishi kerak" },
          { status: 400 }
        )
      }
      if (code.includes('invalid') && code.includes('email')) {
        return NextResponse.json({ error: "Email manzili formati noto'g'ri" }, { status: 400 })
      }
      console.error('[signup] createUser error:', error.message)
      return NextResponse.json(
        { error: error.message || "Ro'yxatdan o'tishda xatolik yuz berdi" },
        { status: 400 }
      )
    }

    if (!data?.user) {
      return NextResponse.json({ error: 'Foydalanuvchi yaratilmadi' }, { status: 500 })
    }

    const userId = data.user.id
    const now = new Date().toISOString()

    // Profil ma'lumotlarini registered_users va tegishli jadvallarga saqlash
    try {
      // 1. registered_users jadvaliga yozish ('USER' — DB CHECK constraint bilan mos)
      await admin.from('registered_users').upsert({
        id: userId,
        email: cleanEmail,
        name: cleanName,
        full_name: cleanName,
        role: 'USER',
        ...(cleanPhone ? { phone: cleanPhone } : {}),
        ...(cleanCity ? { city: cleanCity } : {}),
        is_active: true,
        status: 'active',
        created_at: now,
        updated_at: now,
      })

      // 2. Agar ADVOKAT bo'lsa — advocate_profiles ga litsenziya ma'lumotlarini saqlash
      if (validatedRole === 'advocate') {
        const specs = specialties
          ? Array.isArray(specialties)
            ? specialties
            : String(specialties).split(',').map((s: string) => s.trim())
          : ['Fuqarolik huquqi', 'Biznes huquqi']

        await admin.from('advocate_profiles').upsert({
          id: userId,
          user_id: userId,
          full_name: name,
          email: cleanEmail,
          phone: phone || '',
          license_number: licenseNumber.trim(),
          bar_association: barAssociation.trim(),
          specialties: specs,
          location_city: city || 'Toshkent',
          experience_years: 3,
          hourly_rate: 200000,
          verification_status: 'approved',
          verified_at: now,
          rating: 5.0,
          review_count: 0,
          created_at: now,
          updated_at: now,
        })
      }

      // 3. Agar ADVOKAT BO‘LMOQCHI TALABA (Yosh advokat) bo'lsa — law_student_profiles va student_wallets ochish
      if (validatedRole === 'law_student') {
        await admin.from('law_student_profiles').upsert({
          id: userId,
          user_id: userId,
          full_name: name,
          email: cleanEmail,
          phone: phone || '',
          university: university || inviteRecord?.university || 'TDYU',
          faculty: inviteRecord?.faculty || 'Yurisprudensiya',
          study_year: inviteRecord?.study_year || 3,
          student_id_number: inviteRecord?.student_id_code || 'NOMZOD-' + Math.floor(100000 + Math.random() * 900000),
          verification_status: 'approved',
          created_at: now,
          updated_at: now,
        })

        await admin.from('student_wallets').upsert({
          student_id: userId,
          balance: 0,
          total_earned: 0,
          created_at: now,
          updated_at: now,
        })

        if (inviteRecord?.id) {
          await admin
            .from('law_student_invitations')
            .update({ status: 'claimed', claimed_by_user_id: userId, claimed_at: now })
            .eq('id', inviteRecord.id)
        }
      }
    } catch (saveErr) {
      console.warn('[signup] profile save error:', saveErr)
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Muvaffaqiyatli ro‘yxatdan o‘tdingiz',
        user: { id: userId, email: cleanEmail, role: validatedRole },
        needsEmailConfirmation: false,
      },
      { status: 201 }
    )
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Xatolik yuz berdi'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
