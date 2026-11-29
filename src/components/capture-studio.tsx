"use client";

import { useState } from "react";
import { MobileCapture } from "./mobile-capture";
import { PhotoUpload } from "./photo-upload";
import { VideoExtract } from "./video-extract";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function CaptureStudio({ inspectionId, title }: { inspectionId: string; title: string }) {
  const [tab, setTab] = useState("video");
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-5">
      <div>
        <p className="text-sm text-muted-foreground">Nova campanha</p>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      </div>
      <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
        <TabsList className="h-auto w-full flex-wrap justify-start">
          <TabsTrigger value="video">Vídeo + GPS</TabsTrigger>
          <TabsTrigger value="fotos">Fotos georreferenciadas</TabsTrigger>
          <TabsTrigger value="captura">Captura no celular</TabsTrigger>
        </TabsList>
        <TabsContent value="video" className="pt-2">
          <VideoExtract inspectionId={inspectionId} />
        </TabsContent>
        <TabsContent value="fotos" className="pt-2">
          <PhotoUpload inspectionId={inspectionId} />
        </TabsContent>
        <TabsContent value="captura" className="pt-2">
          <MobileCapture inspectionId={inspectionId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
