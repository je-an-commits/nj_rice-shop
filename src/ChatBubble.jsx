import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase } from './lib/supabase'
import { getMessages, sendMessage } from './lib/api'
import { useAuth } from './context/AuthContext'
import { MessageCircle, X, Send, Loader2 } from 'lucide-react'

export default function ChatBubble() {
  const { mergedUser } = useAuth()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [unread, setUnread] = useState(0)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [typers, setTypers] = useState({})
  const bottomRef = useRef(null)
  const typingTimeoutRef = useRef(null)
  const typingChannelRef = useRef(null)

  useEffect(() => {
    getMessages().then(setMessages).catch(() => {})

    const channel = supabase
      .channel('chat-messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        setMessages((prev) => [...prev, payload.new])
        if (!open && payload.new?.user_id !== mergedUser?.id) {
          setUnread((prev) => prev + 1)
        }
      })
      .subscribe()

    const typingChannel = supabase
      .channel('chat-typing')
      .on('broadcast', { event: 'typing' }, (payload) => {
        const { user_id, username, role, branch_name } = payload.payload
        if (user_id && user_id !== mergedUser?.id) {
          setTypers((prev) => ({
            ...prev,
            [user_id]: { username, role, branch_name, timestamp: Date.now() },
          }))
        }
      })
      .subscribe()

    typingChannelRef.current = typingChannel

    return () => {
      supabase.removeChannel(channel)
      supabase.removeChannel(typingChannel)
    }
  }, [open, mergedUser?.id])

  useEffect(() => {
    if (!open) return
    const interval = setInterval(() => {
      setTypers((prev) => {
        const now = Date.now()
        const next = {}
        for (const [id, info] of Object.entries(prev)) {
          if (now - info.timestamp < 3000) next[id] = info
        }
        return next
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [open])

  const broadcastTyping = useCallback(() => {
    if (!mergedUser || !typingChannelRef.current) return
    typingChannelRef.current.send({
      type: 'broadcast',
      event: 'typing',
      payload: {
        user_id: mergedUser.id,
        username: mergedUser.username || mergedUser.email,
        role: mergedUser.role || 'Cashier',
        branch_name: mergedUser.branch_name || null,
      },
    })
  }, [mergedUser])

  const handleInputChange = (e) => {
    setInput(e.target.value)
    if (!typingTimeoutRef.current) {
      broadcastTyping()
      typingTimeoutRef.current = setTimeout(() => {
        typingTimeoutRef.current = null
      }, 2000)
    }
  }

  const openChat = () => {
    setOpen(true)
    setUnread(0)
  }

  const closeChat = () => {
    setOpen(false)
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView()
  }, [messages])

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView()
    }
  }, [open])

  const handleSend = async (e) => {
    e.preventDefault()
    const text = input.trim()
    if (!text || !mergedUser) return
    setSending(true)
    try {
      await sendMessage({
        user_id: mergedUser.id,
        username: mergedUser.username || mergedUser.email,
        role: mergedUser.role || 'Cashier',
        branch_name: mergedUser.branch_name || null,
        message: text,
      })
      setInput('')
    } catch {} finally {
      setSending(false)
    }
  }

  return (
    <>
      {!open && (
        <button
          onClick={openChat}
          className="fixed bottom-5 right-5 z-50 bg-blue-600 text-white rounded-full p-3.5 shadow-lg hover:bg-blue-700 transition cursor-pointer"
          title="Open chat"
        >
          <MessageCircle className="w-6 h-6" />
          {unread > 0 && (
            <span className="absolute -top-1 -right-1 bg-yellow-400 text-black text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </button>
      )}

      {open && (
        <div className="fixed bottom-5 right-5 z-50 w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between bg-gradient-to-r from-blue-600 to-blue-700 px-4 py-3">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-white" />
              <span className="text-sm font-bold text-white">Team Chat</span>
            </div>
            <button onClick={closeChat} className="text-white/80 hover:text-white cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-72 sm:max-h-80">
            {messages.map((msg) => {
              const isMe = msg.user_id === mergedUser?.id
              return (
                <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] px-3 py-2 rounded-2xl text-sm ${
                    isMe
                      ? 'bg-blue-600 text-white rounded-br-md'
                      : 'bg-gray-100 text-gray-800 rounded-bl-md'
                  }`}>
                    {!isMe && (
                      <p className="text-[10px] font-semibold text-gray-500 mb-0.5">{msg.username}{msg.branch_name ? ` · ${msg.branch_name}` : ''}</p>
                    )}
                    <p className="leading-snug">{msg.message}</p>
                    <p className={`text-[9px] mt-0.5 ${isMe ? 'text-blue-200' : 'text-gray-400'}`}>
                      {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
              )
            })}
            <div ref={bottomRef} />
          </div>

          {Object.keys(typers).length > 0 && (
            <div className="text-xs text-gray-400 italic px-3 pb-1 -mt-1 bg-white">
              {Object.values(typers).map((t) => t.username).join(', ')}{' '}
              {Object.keys(typers).length === 1 ? 'is' : 'are'} typing...
            </div>
          )}

          <form onSubmit={handleSend} className="border-t border-gray-200 p-3 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={handleInputChange}
              placeholder="Type a message..."
              maxLength={500}
              className="flex-1 border border-gray-300 rounded-full px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="bg-blue-600 text-white rounded-full p-2 hover:bg-blue-700 disabled:opacity-50 cursor-pointer transition shrink-0"
            >
              {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            </button>
          </form>
        </div>
      )}
    </>
  )
}
