"use client";

import { useActionState, useState } from "react";
import { createCinemaAction } from "@/app/staff-actions";
import { iconPath, pictureOf } from "@/lib/dauerkino";
import { Problem } from "./forms";
import { PicturePicker } from "./picture-picker";

export function NewCinema() {
  const [image, setImage] = useState(iconPath("klassiker"));
  const [title, setTitle] = useState("");
  const [result, action, busy] = useActionState(createCinemaAction, null);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="picture" value={pictureOf(image) ?? ""} />
      <PicturePicker name={title} image={image} onPick={setImage} />
      <div className="flex gap-2">
        <input name="title" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={40} autoComplete="off" aria-label="Titel" placeholder="Zum Beispiel: Dauerkino Horror" className="field" />
        <button disabled={busy} className="btn btn-primary">
          Anlegen
        </button>
      </div>
      <Problem result={result} />
    </form>
  );
}
