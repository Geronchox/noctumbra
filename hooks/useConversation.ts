import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { callGemini, generateConversationTitle } from '../lib/gemini';
import { Message } from '../types';

export function useConversation(conversationId: string) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [sending, setSending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState<string>('');

  const messagesRef = useRef<Message[]>([]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    async function fetchMessages() {
      try {
        const { data, error } = await supabase
          .from('messages')
          .select('*')
          .eq('conversation_id', conversationId)
          .order('created_at', { ascending: true });

        if (error) {
          console.error('Error fetching messages:', error);
          return;
        }

        if (data) {
          setMessages(data as Message[]);
        }
      } catch (err) {
        console.error('Error fetching messages:', err);
      } finally {
        setLoading(false);
      }
    }

    fetchMessages();
  }, [conversationId]);

  const sendMessage = useCallback(async (content: string) => {
    if (sending || !content.trim()) {
      return;
    }

    setSending(true);
    setError(null);

    try {
      const { data: userMessageData, error: userMessageError } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          role: 'user',
          content: content.trim(),
        })
        .select()
        .single();

      if (userMessageError) {
        console.error('Error inserting user message:', userMessageError);
        setError('No se pudo enviar el mensaje. Intentá de nuevo.');
        return;
      }

      const userMessage = userMessageData as Message;
      setMessages((prev) => [...prev, userMessage]);

      const currentMessages = messagesRef.current;

      if (currentMessages.length === 0) {
        const generatedTitle = await generateConversationTitle(content.trim());
        await supabase
          .from('conversations')
          .update({ title: generatedTitle })
          .eq('id', conversationId);
        setTitle(generatedTitle);
      }

      const history = currentMessages
        .concat(userMessage)
        .map((msg) => ({
          role: msg.role === 'user' ? 'user' : 'model',
          parts: [{ text: msg.content }],
        }));

      const assistantResponseText = await callGemini(history);

      const { data: assistantMessageData, error: assistantMessageError } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          role: 'assistant',
          content: assistantResponseText,
        })
        .select()
        .single();

      if (assistantMessageError) {
        console.error('Error inserting assistant message:', assistantMessageError);
        setError('No se pudo guardar la respuesta. Intentá de nuevo.');
        return;
      }

      const assistantMessage = assistantMessageData as Message;
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      console.error('Error sending message:', err);
      const message = err instanceof Error ? err.message : '';
      setError(
        message === 'RATE_LIMIT_EXCEEDED' || message === 'SERVICE_AT_CAPACITY'
          ? message
          : 'No se pudo obtener respuesta. Intentá de nuevo.'
      );
    } finally {
      setSending(false);
    }
  }, [conversationId, sending]);

  return { messages, loading, sending, error, sendMessage, title };
}
