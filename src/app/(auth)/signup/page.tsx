'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { authService } from '@/services/supabase-auth'
import { getRoleDashboardPath } from '@/lib/roles'

export default function SignUpPage() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)
    setSuccess(null)

    if (!name.trim()) {
      setError('To‘liq ismingizni kiriting')
      setIsLoading(false)
      return
    }

    if (!email.trim() || !email.includes('@')) {
      setError('To‘g‘ri email manzilini kiriting')
      setIsLoading(false)
      return
    }

    if (password.length < 6) {
      setError('Parol kamida 6 ta belgidan iborat bo‘lishi kerak')
      setIsLoading(false)
      return
    }

    if (password !== confirmPassword) {
      setError('Kiritilgan parollar mos kelmadi')
      setIsLoading(false)
      return
    }

    try {
      const result = await authService.signUp(email, password, name.trim())

      if (result.success) {
        if (result.needsEmailConfirmation) {
          setSuccess(
            "Ro'yxatdan o'tish muvaffaqiyatli! Tasdiqlash xati emailingizga yuborildi. Iltimos, pochtangizni tekshiring."
          )
          setTimeout(() => {
            router.replace('/signin?registered=1')
          }, 2500)
          return
        }

        setSuccess("Ro'yxatdan muvaffaqiyatli o'tdingiz!")
        const role = result.data?.platformRole || result.data?.role
        setTimeout(() => {
          router.push(getRoleDashboardPath(role))
        }, 1200)
      } else {
        setError(result.error || "Ro'yxatdan o'tish xatosi yuz berdi")
      }
    } catch {
      setError("Noma'lum xatolik yuz berdi. Iltimos, qayta urinib ko'ring.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="w-full max-w-md mx-auto py-8 px-4 sm:px-6">
      {/* Header */}
      <div className="text-center mb-8 flex flex-col items-center">
        <Link href="/" className="mb-4 inline-flex items-center gap-3 group">
          <div className="w-12 h-12 rounded-xl bg-[#0a1931] flex items-center justify-center p-1.5 shadow-md border border-slate-700/50 group-hover:scale-105 transition-transform">
            <img src="/logo.png" alt="JURISTIV" className="w-full h-full object-contain" />
          </div>
          <span className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
            JURIST<span className="text-blue-600">IV</span>
          </span>
        </Link>
        <h2 className="text-3xl font-extrabold text-gray-900 dark:text-white mb-2">Ro'yxatdan o'tish</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Hisob yaratish uchun ma'lumotlaringizni kiriting
        </p>
      </div>

      {/* Success Message */}
      {success && (
        <div className="mb-6 p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl text-green-700 dark:text-green-300 text-sm font-medium flex items-center gap-2">
          <span>✅</span>
          <span>{success}</span>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-300 text-sm font-medium flex items-center gap-2">
          <span>⚠️</span>
          <span>{error}</span>
        </div>
      )}

      {/* Sign Up Form */}
      <form onSubmit={onSubmit} className="space-y-4 bg-white dark:bg-gray-900 p-6 sm:p-8 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm">
        <div>
          <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
            To'liq ismingiz *
          </label>
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 border rounded-xl bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-blue-500"
            placeholder="Ismingizni kiriting"
            required
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
            Email manzili *
          </label>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 border rounded-xl bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-blue-500"
            placeholder="name@example.com"
            required
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
            Parol *
          </label>
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 border rounded-xl bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-blue-500"
            placeholder="••••••••"
            required
            minLength={6}
          />
          <p className="mt-1 text-[11px] text-gray-400">Kamida 6 ta belgi</p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
            Parolni tasdiqlang *
          </label>
          <input
            type="password"
            value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 border rounded-xl bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-blue-500"
            placeholder="••••••••"
            required
            minLength={6}
          />
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white py-3.5 px-4 rounded-xl font-bold text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-500/20"
        >
          {isLoading ? "Ro'yxatdan o'tilmoqda..." : "Ro'yxatdan o'tish"}
        </button>
      </form>

      {/* Sign In Link */}
      <div className="mt-8 text-center">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Hisobingiz bormi?{' '}
          <Link href="/signin" className="text-blue-600 hover:text-blue-500 font-bold">
            Tizimga kirish
          </Link>
        </p>
      </div>
    </div>
  )
}
