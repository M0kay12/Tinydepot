import { useState, type FormEvent } from 'react'
import { languages, translate, type LanguageCode } from '../i18n'
import { Bot, Send, Sparkles, Trash2, Loader2 } from 'lucide-react'

type InventoryItem = {
  id: string | number
  name: string
  sku: string
  category: string
  quantity: number
  minimum: number
  price: number
  cost: number
}

type Message = {
  role: 'user' | 'assistant'
  content: string
}

type Props = {
  items: InventoryItem[]
  dark: boolean
  language: LanguageCode
}

const suggestions = [
  'Which items are running low?',
  'How much inventory value do I have?',
  'Show me my stock summary.',
  'Which products need restocking?'
]

export default function AIAssistant({ items, dark, language }: Props) {
  const t = (key: string) => translate(language, key)
  const languageName = languages.find(entry => entry.code === language)?.name ?? 'English'
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: t('Hello! I am your TinyDepot AI Assistant, powered by Qwen. I can help you understand your inventory, identify low-stock products and calculate inventory value. What would you like to know?')
    }
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0)
  const inventoryValue = items.reduce(
    (sum, item) => sum + item.quantity * item.cost, 0
  )
  const lowItems = items.filter(item => item.quantity <= item.minimum)
  const outOfStock = items.filter(item => item.quantity === 0)

  const inventoryContext = `
You are TinyDepot AI, a helpful inventory assistant for a small business.
Respond in ${languageName}. Always use the selected language unless the user explicitly asks for another language.
Answer using the inventory information below. Do not invent products, quantities,
prices, or business information. If information is unavailable, say so.
Be clear, practical, and concise. Currency values are stored in TRY.

INVENTORY SUMMARY:
Number of different products: ${items.length}
Total units in stock: ${totalUnits}
Inventory cost value: ${inventoryValue.toFixed(2)} TRY
Low-stock products: ${lowItems.length}
Out-of-stock products: ${outOfStock.length}

PRODUCT DETAILS:
${items.length === 0 ? 'There are currently no products in the inventory.' : items.map(item =>
  `Name: ${item.name} | SKU: ${item.sku} | Category: ${item.category} | Quantity: ${item.quantity} | Threshold: ${item.minimum} | Selling price: ${item.price} TRY | Cost price: ${item.cost} TRY`
).join('\n')}

LOW-STOCK PRODUCTS:
${lowItems.length === 0 ? 'There are no low-stock products.' : lowItems.map(item =>
  `${item.name}: ${item.quantity} units remaining (threshold: ${item.minimum})`
).join('\n')}
`

  async function sendMessage(text: string) {
    const question = text.trim()
    if (!question || loading) return

    const updatedMessages: Message[] = [
      ...messages,
      { role: 'user', content: question }
    ]

    setMessages(updatedMessages)
    setInput('')
    setError('')
    setLoading(true)

    try {
      const response = await fetch('/ollama/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'qwen2.5:3b',
          stream: false,
          messages: [
            { role: 'system', content: inventoryContext },
            ...updatedMessages.slice(-12)
          ],
          options: {
            temperature: 0.3
          }
        })
      })

      if (!response.ok) {
        const details = await response.text()
        throw new Error(details || `Ollama returned HTTP ${response.status}`)
      }

      const data = await response.json()
      const answer = data.message?.content?.trim()

      if (!answer) {
        throw new Error('Ollama returned an empty response.')
      }

      setMessages(previous => [
        ...previous,
        { role: 'assistant', content: answer }
      ])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('Unable to connect to Ollama. Check that Ollama is running.')
      )
    } finally {
      setLoading(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void sendMessage(input)
  }

  const panel = dark
    ? 'border-slate-700 bg-slate-900 text-slate-100'
    : 'border-slate-200 bg-white text-slate-900'

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className={`${panel} rounded-2xl border p-5 sm:p-6`}>
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
            <Sparkles size={25} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold">{t('TinyDepot AI Assistant')}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('Powered locally by Qwen 2.5')} · Ollama
            </p>
          </div>
          <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700 dark:bg-green-950 dark:text-green-300">
            {t('Local AI')}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: t('Products'), value: items.length },
            { label: t('Total units'), value: totalUnits },
            { label: t('Low stock'), value: lowItems.length },
            { label: t('Out of stock'), value: outOfStock.length }
          ].map(stat => (
            <div key={stat.label} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
              <p className="mt-1 text-xl font-bold">{stat.value}</p>
            </div>
          ))}
        </div>

        <div className={`mt-4 flex min-h-[350px] max-h-[480px] flex-col gap-4 overflow-y-auto rounded-xl border p-4 ${dark ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
          {messages.map((message, index) => (
            <div
              key={index}
              className={`flex gap-2 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {message.role === 'assistant' && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                  <Bot size={18} />
                </div>
              )}
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 ${
                message.role === 'user'
                  ? 'bg-blue-600 text-white'
                  : dark
                    ? 'bg-slate-800 text-slate-100'
                    : 'bg-white text-slate-800 shadow-sm'
              }`}>
                {message.content}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 size={17} className="animate-spin" />
              {t('Qwen is thinking...')}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              {error}
              <p className="mt-1 text-xs">{t('Make sure Ollama is running on your computer.')}</p>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex items-end gap-2">
          <textarea
            value={input}
            onChange={event => setInput(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                void sendMessage(input)
              }
            }}
            placeholder={t('Ask something about your inventory...')}
            rows={2}
            disabled={loading}
            className={`min-w-0 flex-1 resize-none rounded-xl border px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-950 ${
              dark
                ? 'border-slate-700 bg-slate-800 text-white placeholder:text-slate-500'
                : 'border-slate-300 bg-white text-slate-900'
            }`}
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={t('Send message')}
          >
            <Send size={18} />
          </button>
        </form>

        <div className="mt-3 flex items-center justify-between">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('Enter to send · Shift + Enter for a new line')}
          </p>
          <button
            type="button"
            onClick={() => {
              setMessages([{
                role: 'assistant',
                content: t('Conversation cleared. What would you like to know about your inventory?')
              }])
              setError('')
            }}
            disabled={loading}
            className="flex items-center gap-1 text-xs text-slate-500 hover:text-red-600 disabled:opacity-50"
          >
            <Trash2 size={14} /> {t('Clear chat')}
          </button>
        </div>
      </div>

      <div>
        <h3 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
          {t('Suggested questions')}
        </h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {suggestions.map(question => (
            <button
              key={question}
              type="button"
              disabled={loading}
              onClick={() => void sendMessage(question)}
              className={`flex items-center gap-2 rounded-xl border p-3 text-left text-sm transition hover:border-blue-400 hover:bg-blue-50 disabled:opacity-50 dark:hover:bg-blue-950/30 ${
                dark
                  ? 'border-slate-700 bg-slate-900 text-slate-200'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <Sparkles size={16} className="shrink-0 text-blue-600" />
              {t(question)}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
