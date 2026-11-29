import { useState, useRef } from 'react'

function AudioRecorder() {
  const [isRecording, setIsRecording] = useState(false)
  const [audioUrl, setAudioUrl] = useState(null)
  const [audioBlob, setAudioBlob] = useState(null)
  const [uploadStatus, setUploadStatus] = useState("")

  const recorderRef = useRef(null)
  const chunksRef = useRef([])

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true
      })

      const recorder = new MediaRecorder(stream)
      recorderRef.current = recorder
      chunksRef.current = []

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      recorder.onstop = () => {
        const audioBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType
        })

        setAudioBlob(audioBlob)

        const url = URL.createObjectURL(audioBlob)

        setAudioUrl(previous => {
          if (previous) URL.revokeObjectURL(previous)
          return url
        })

        stream.getTracks().forEach(track => track.stop())
      }

      recorder.start()
      setIsRecording(true)

    } catch (error) {
      console.error("Recording failed", error)
    }
  }

  function stopRecording() {
    recorderRef.current.stop()
    setIsRecording(false)
  }

  async function uploadAudio() {
    if (!audioBlob) return

    const formData = new FormData()
    formData.append("file", audioBlob, "consultation.webm")

    try {
      setUploadStatus("Uploading...")

      const response = await fetch(
        "http://localhost:8000/upload-audio",
        {
          method: "POST",
          body: formData
        }
      )

      if (!response.ok) {
        throw new Error("Upload failed")
      }

      const data = await response.json()

      setUploadStatus(data.message)
      console.log(data)

    } catch (error) {
      setUploadStatus("Upload failed")
      console.error(error)
    }
  }

  return (
    <div>
      <button
        onClick={startRecording}
        disabled={isRecording}
      >
        Start Recording
      </button>

      <button
        onClick={stopRecording}
        disabled={!isRecording}
      >
        Stop Recording
      </button>

      {isRecording && <p>Recording...</p>}

      {audioUrl && <audio src={audioUrl} controls />}

      {audioBlob && (
        <button
          onClick={uploadAudio}
          disabled={isRecording}
        >
          Upload Recording
        </button>
      )}

      <p>{uploadStatus}</p>
    </div>
  )
}

export default AudioRecorder