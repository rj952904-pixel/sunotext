/* SunoText Creator Suite: Voice Lab, Emotion, Subtitles, Reel Export, Translation, Audiobooks */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const root = $("creator-suite");
  if (!root) return;
  const status = $("suite-status");
  const say = (msg, kind="info") => { status.textContent=msg; status.dataset.kind=kind; };
  const blobUrl = blob => URL.createObjectURL(blob);
  const download = (blob,name) => { const u=blobUrl(blob),a=document.createElement("a");a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000); };
  const escapeHtml = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  async function voices() {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
    try {
      const r=await fetch("/api/edge-voices",{cache:"no-store",signal:controller.signal});
      if(!r.ok) throw Error("Neural voice service is temporarily unavailable (HTTP "+r.status+"). Try again later.");
      const d=await r.json();
      if(!Array.isArray(d.voices)||!d.voices.length) throw Error("No supported neural voices are available right now.");
      return d.voices;
    } catch(e) {
      if(e.name==="AbortError") throw Error("Voice list timed out. The free voice provider may be busy; other Creator Suite tools can still be used.");
      throw e;
    } finally { clearTimeout(timer); }
  }
  async function makeAudio(text,voice,preset="natural") {
    let lastError;
    for(let attempt=1;attempt<=2;attempt++){
      try{
        const r=await fetch("/api/generate-free",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text,voice_id:voice,preset,language:"Other / multilingual",speed:1,pitch_hz:0,volume:100,emotion:"neutral",intensity:50})});
        if(!r.ok){let d={};try{d=await r.json()}catch(_){}const err=Error(d.detail||"Speech generation failed (HTTP "+r.status+").");if(r.status===429||r.status===400)throw err;lastError=err;if(attempt===2)throw err;await new Promise(resolve=>setTimeout(resolve,1500*attempt));continue;}
        const b=await r.blob();if(!b.size)throw Error("Speech service returned an empty audio file.");return b;
      }catch(e){lastError=e;if(attempt===2||/HTTP 400|HTTP 429/.test(e.message))throw e;await new Promise(resolve=>setTimeout(resolve,1500*attempt));}
    }
    throw lastError||Error("Speech generation failed. Please retry.");
  }
  function fillVoiceSelect(select,list) { select.replaceChildren();list.forEach(v=>{const o=document.createElement("option");o.value=v.voice_id;o.textContent=(v.name||v.voice_id)+" · "+(v.locale||"");select.append(o);}); }
  // Feature navigation
  root.querySelectorAll("[data-suite-tab]").forEach(btn=>btn.addEventListener("click",()=>{
    root.querySelectorAll("[data-suite-tab]").forEach(b=>b.classList.toggle("active",b===btn));
    root.querySelectorAll("[data-suite-panel]").forEach(p=>p.hidden=p.dataset.suitePanel!==btn.dataset.suiteTab);
  }));

  // 1. Voice Comparison Lab. Bind the button BEFORE loading remote voices so a slow
  // provider cannot leave the visible button without a click handler.
  const compareText=$("compare-text"),compareSelect=$("compare-voices"),compareGo=$("compare-generate"),compareOut=$("compare-results");
  compareGo.addEventListener("click",async()=>{
    const chosen=[...compareSelect.selectedOptions].map(o=>o.value).slice(0,3);
    const script=compareText.value.trim();
    if(!script)return say("Enter a sample script first.","error");
    if(!chosen.length)return say("No voices are loaded yet. The free voice provider may be unavailable; try again later.","error");
    compareGo.disabled=true;compareOut.replaceChildren();
    try {
      for(let i=0;i<chosen.length;i++){
        say("Generating voice "+(i+1)+" of "+chosen.length+"…");
        const b=await makeAudio(script,chosen[i]);
        const url=blobUrl(b),card=document.createElement("div");card.className="suite-result-card";
        const option=[...compareSelect.options].find(o=>o.value===chosen[i]);
        const title=document.createElement("strong");title.textContent=option?.textContent||chosen[i];
        const audio=document.createElement("audio");audio.controls=true;audio.src=url;
        const a=document.createElement("a");a.href=url;a.download="sunotext-voice-"+(i+1)+".mp3";a.textContent="Download MP3";
        card.append(title,audio,a);compareOut.append(card);
      }
      say("Voice comparison samples are ready. Listen and choose your favourite.","success");
    } catch(e){say(e.message||"Voice comparison failed.","error");}
    finally{compareGo.disabled=false;}
  });
  (async()=>{
    try {
      const list=await voices();
      list.forEach(v=>{const o=document.createElement("option");o.value=v.voice_id;o.textContent=(v.name||v.voice_id)+" · "+v.locale;compareSelect.append(o);});
      say("Voice Lab ready. Choose up to three voices.","success");
    } catch(e) { say("Voice Lab: "+e.message+" Other local tools remain available.","error"); }
  })();

  // 2. Emotion detection: transparent, editable heuristic, not a claim of human-level understanding.
  $("emotion-detect").addEventListener("click",()=>{
    const t=$("emotion-text").value.trim();if(!t)return say("Paste text to analyze first.","error");
    const rules=[
      ["romantic",/\b(love|miss you|heart|beloved|romance|kiss|forever|मोहब्बत|प्यार|इश्क|प्रेम|आठवण)\b/i],
      ["sad",/\b(sad|alone|pain|tears|lost|broken|goodbye|दर्द|अकेला|आंसू|तन्हा|दुःख|विरह)\b/i],
      ["happy",/\b(happy|joy|smile|celebrate|wonderful|खुशी|हँसी|आनंद|आनंदी)\b/i],
      ["motivational",/\b(achieve|dream|success|believe|strong|never give up|जीत|सपना|हिम्मत|यश|ध्येय)\b/i],
      ["dramatic",/[!?]{2,}|\b(secret|truth|shock|danger|सच|राज|खतरा|धक्का)\b/i],
      ["calm",/\b(peace|breathe|quiet|relax|nature|शांति|सुकून|शांत|निसर्ग)\b/i]
    ];
    const scores=rules.map(([name,re])=>({name,score:(t.match(new RegExp(re.source,"gi"))||[]).length}));
    scores.sort((a,b)=>b.score-a.score);const winner=scores[0].score?scores[0].name:"neutral";
    $("emotion-result").textContent="Suggested expression: "+winner[0].toUpperCase()+winner.slice(1)+". This is a simple keyword-based suggestion; review it yourself.";
    $("emotion-choice").value=winner;$("emotion-suite-intensity").value=winner==="neutral"?35:65;
    $("emotion-apply").disabled=false;say("Emotion suggestion ready. You can change it before applying.","success");
  });
  $("emotion-apply").addEventListener("click",()=>{
    const mainEmotion=$("emotion");
    const mainIntensity=$("emotion-intensity");
    const suiteIntensity=$("emotion-suite-intensity");
    const selectedEmotion=$("emotion-choice").value;
    const intensity=String(Math.max(0,Math.min(100,Number(suiteIntensity.value)||0)));
    if(!mainEmotion || !mainIntensity){
      say("Could not find the main Voice Studio emotion controls. Refresh the page and try again.","error");
      return;
    }
    mainEmotion.value=selectedEmotion;
    mainIntensity.value=intensity;
    mainEmotion.dispatchEvent(new Event("change",{bubbles:true}));
    mainIntensity.dispatchEvent(new Event("input",{bubbles:true}));
    mainIntensity.dispatchEvent(new Event("change",{bubbles:true}));
    const output=$("emotion-intensity-value");
    if(output) output.textContent=intensity+"%";
    say("Applied "+selectedEmotion+" expression at "+intensity+"% intensity to Voice Studio. Generate your voiceover to hear the change.","success");
    mainEmotion.scrollIntoView({behavior:"smooth",block:"center"});
  });

  // 3. Subtitle designer: break text into readable captions and export SRT/VTT.
  let subtitleRows=[];
  const timecode=s=>{const ms=Math.max(0,Math.round(s*1000)),h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000),sec=Math.floor(ms%60000/1000),mill=ms%1000;return [h,m,sec].map(n=>String(n).padStart(2,"0")).join(":")+","+String(mill).padStart(3,"0");};
  $("subtitle-build").addEventListener("click",()=>{
    const text=$("designer-script").value.trim();if(!text)return say("Enter subtitle text first.","error");
    const max=Math.max(12,Math.min(90,Number($("designer-max").value)||36)),dur=Math.max(.6,Math.min(30,Number($("designer-duration").value)||2.8)),gap=Math.max(0,Math.min(3,Number($("designer-gap").value)||0));
    const words=text.replace(/\r/g,"").split(/\s+/);const lines=[];let line="";
    words.forEach(w=>{if((line+" "+w).trim().length>max&&line){lines.push(line);line=w;}else line=(line+" "+w).trim();});if(line)lines.push(line);
    let cursor=0;subtitleRows=lines.map((caption,i)=>{const seconds=Math.max(dur,caption.split(/\s+/).length/2.7);const row={i:i+1,start:cursor,end:cursor+seconds,text:caption};cursor+=seconds+gap;return row;});
    const style=$("designer-style").value,preview=$("subtitle-visual");preview.innerHTML=subtitleRows.slice(0,4).map(x=>'<div class="subtitle-sample '+style+'">'+escapeHtml(x.text)+'</div>').join("");
    $("subtitle-count").textContent=subtitleRows.length+" captions · "+cursor.toFixed(1)+" seconds estimated";
    $("subtitle-download").disabled=false;say("Created "+subtitleRows.length+" captions. Timing is estimated; adjust it against your actual audio before publishing.","success");
  });
  $("subtitle-download").addEventListener("click",()=>{
    if(!subtitleRows.length)return;
    const srt=subtitleRows.map(x=>x.i+"\n"+timecode(x.start)+" --> "+timecode(x.end)+"\n"+x.text).join("\n\n")+"\n";
    download(new Blob([srt],{type:"application/x-subrip;charset=utf-8"}),"sunotext-subtitles.srt");
  });
  $("subtitle-use-main").addEventListener("click",()=>{if(subtitleRows.length){$("script").value=subtitleRows.map(x=>x.text).join("\n");$("script").dispatchEvent(new Event("input",{bubbles:true}));say("Subtitle text copied to the main Voice Studio.","success");}});

  // 4. Reel editor: browser-local preview and real-time MediaRecorder export when supported.
  let reelVideoUrl=null,reelAudioUrl=null,reelAudioBlob=null;
  const video=$("reel-video"),audio=$("reel-audio"),canvas=$("reel-canvas"),ctx=canvas.getContext("2d");
  $("reel-volume").addEventListener("input",e=>{$("reel-volume-value").textContent=e.target.value+"%";});
  $("reel-video-file").addEventListener("change",e=>{
    const f=e.target.files&&e.target.files[0];if(!f)return;
    if(reelVideoUrl)URL.revokeObjectURL(reelVideoUrl);
    reelVideoUrl=blobUrl(f);video.src=reelVideoUrl;video.load();
    say("Video selected. Wait for its preview and duration to load before exporting.");
  });
  video.addEventListener("loadedmetadata",()=>say("Video ready ("+Math.round(video.duration||0)+" seconds). Add voiceover audio, then export.","success"));
  video.addEventListener("error",()=>say("This video format could not be previewed by your browser. Try MP4 (H.264) video.","error"));
  $("reel-audio-file").addEventListener("change",e=>{
    const f=e.target.files&&e.target.files[0];if(!f)return;
    reelAudioBlob=f;if(reelAudioUrl)URL.revokeObjectURL(reelAudioUrl);
    reelAudioUrl=blobUrl(f);audio.src=reelAudioUrl;audio.load();
    say("Voiceover audio selected. Wait for the audio player to load, then export.");
  });
  $("reel-use-latest").addEventListener("click",()=>{const src=$("audio-player").src;if(!src)return say("Generate a voiceover in the main studio first.","error");fetch(src).then(r=>r.blob()).then(b=>{reelAudioBlob=b;if(reelAudioUrl)URL.revokeObjectURL(reelAudioUrl);reelAudioUrl=blobUrl(b);audio.src=reelAudioUrl;return audio.play().catch(()=>{});}).then(()=>say("Latest generated voiceover loaded.","success")).catch(e=>say("Could not load the latest audio: "+e.message,"error"));});
  $("reel-export").addEventListener("click",async()=>{
    if(!video.src||!video.videoWidth||!Number.isFinite(video.duration)||video.duration<=0)return say("Choose a supported video and wait until its preview and duration finish loading.","error");
    if(!reelAudioBlob||!reelAudioUrl)return say("Choose an audio file or load your latest voiceover.","error");
    if(!window.MediaRecorder||!canvas.captureStream||!ctx)return say("This browser does not support canvas video recording. Try an updated Chrome browser; SRT export is separate.","error");
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return say("This browser does not support audio mixing for video export.","error");
    const btn=$("reel-export");btn.disabled=true;btn.textContent="Preparing export…";
    let ac=null,recorder=null,stream=null,raf=0,stopTimer=0;
    try{
      const requested=Number($("reel-duration").value);
      const max=Math.min(60,video.duration,Number.isFinite(requested)&&requested>0?requested:video.duration);
      if(!Number.isFinite(max)||max<=0)throw Error("Video duration is unavailable. Re-select the video and wait for it to load.");
      const ratio=$("reel-ratio").value;
      const dimensions=ratio==="square"?[1080,1080]:ratio==="landscape"?[1280,720]:[720,1280];
      canvas.width=dimensions[0];canvas.height=dimensions[1];

      const caption=$("reel-caption").value.trim();
      const font=Math.max(20,Math.min(64,Number($("reel-font").value)||38));
      const position=$("reel-caption-position").value,fit=$("reel-fit").value;
      const captionAnimation=$("reel-caption-animation").value;
      const draw=()=>{
        ctx.fillStyle="#080b12";ctx.fillRect(0,0,canvas.width,canvas.height);
        if(video.readyState>=2&&video.videoWidth&&video.videoHeight){
          const vw=video.videoWidth,vh=video.videoHeight;
          const scale=(fit==="contain"?Math.min:Math.max)(canvas.width/vw,canvas.height/vh);
          const w=vw*scale,h=vh*scale;
          ctx.drawImage(video,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
        }
        if(caption){
          ctx.font="700 "+font+"px Arial";ctx.textAlign="left";ctx.textBaseline="middle";
          ctx.lineWidth=7;ctx.strokeStyle="rgba(0,0,0,.88)";
          const words=caption.split(/\s+/),lines=[];let line=[];
          words.forEach(word=>{
            const test=[...line,word].join(" ");
            if(ctx.measureText(test).width>canvas.width-70&&line.length){lines.push(line);line=[word];}
            else line.push(word);
          });
          if(line.length)lines.push(line);
          const step=font*1.3,block=(lines.length-1)*step;
          const center=position==="top"?canvas.height*.16+block/2:position==="middle"?canvas.height*.5:canvas.height*.82-block/2;
          const y=center-block/2;
          const elapsed=Math.max(0,video.currentTime||0);
          const progress=Math.min(.999,elapsed/Math.max(.1,max));
          const activeWord=Math.min(words.length-1,Math.floor(progress*words.length));
          let wordIndex=0;
          lines.forEach((lineWords,i)=>{
            const widths=lineWords.map(w=>ctx.measureText(w).width);
            const total=widths.reduce((a,b)=>a+b,0)+font*.32*(lineWords.length-1);
            let x=(canvas.width-total)/2;
            lineWords.forEach((word,lineWordIndex)=>{
              const highlighted=captionAnimation==="word-highlight"&&wordIndex===activeWord;
              ctx.fillStyle=highlighted?"#ffd54a":"#ffffff";
              ctx.textAlign="left";
              ctx.strokeText(word,x,y+i*step);
              ctx.fillText(word,x,y+i*step);
              x+=widths[lineWordIndex]+font*.32;
              wordIndex++;
            });
          });
        }
      };

      ac=new AC();
      const audioEl=new Audio(reelAudioUrl);audioEl.preload="auto";audioEl.loop=true;
      const source=ac.createMediaElementSource(audioEl),gain=ac.createGain(),dest=ac.createMediaStreamDestination();
      gain.gain.value=Math.max(0,Math.min(1,Number($("reel-volume").value)/100));
      source.connect(gain);gain.connect(dest);gain.connect(ac.destination);

      stream=canvas.captureStream(24);
      dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
      // Prefer a genuine MP4 recording when this browser can encode it.
      // MediaRecorder cannot convert WebM to MP4; unsupported browsers use WebM.
      const mimeCandidates=[
        "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
        "video/mp4",
        "video/webm;codecs=vp8,opus",
        "video/webm;codecs=vp9,opus",
        "video/webm"
      ];
      let options={videoBitsPerSecond:2500000};
      const supported=mimeCandidates.find(t=>MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(t));
      if(supported)options.mimeType=supported;
      try{recorder=new MediaRecorder(stream,options);}
      catch(firstError){
        try{recorder=new MediaRecorder(stream);}
        catch(_){throw Error("Your browser cannot start a WebM recording. Update Chrome or try another browser.");}
      }

      const chunks=[];
      const done=new Promise((resolve,reject)=>{
        recorder.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
        recorder.onerror=e=>reject(Error(e.error?.message||"The browser stopped recording unexpectedly."));
        recorder.onstop=()=>{
          const type=recorder.mimeType||options.mimeType||"video/webm";
          resolve(new Blob(chunks,{type}));
        };
      });
      const stopRecording=()=>{
        if(stopTimer)clearTimeout(stopTimer);
        if(raf)cancelAnimationFrame(raf);
        try{video.pause();}catch(_){}
        try{audioEl.pause();}catch(_){}
        if(recorder&&recorder.state!=="inactive")recorder.stop();
      };
      await ac.resume();
      video.pause();audioEl.pause();video.currentTime=0;audioEl.currentTime=0;
      draw();
      recorder.start(500);
      btn.textContent="Recording…";
      await Promise.all([video.play(),audioEl.play()]);
      const started=performance.now();
      const tick=()=>{
        draw();
        if(video.ended||video.currentTime>=max||performance.now()-started>=max*1000){stopRecording();return;}
        raf=requestAnimationFrame(tick);
      };
      tick();
      stopTimer=setTimeout(stopRecording,Math.ceil(max*1000)+2500);
      const result=await done;
      if(!result.size)throw Error("The browser created an empty recording. Try a shorter clip or another browser.");

      // Keep a visible manual download link: Android browsers sometimes block
      // automatic downloads initiated after asynchronous recording work.
      const url=URL.createObjectURL(result);
      const link=document.createElement("a");
      const isMp4=(recorder.mimeType||result.type||"").toLowerCase().includes("mp4");
      const extension=isMp4?"mp4":"webm";
      link.href=url;link.download="sunotext-reel."+extension;
      link.textContent="Tap here to download your Reel ("+extension.toUpperCase()+")";
      link.className="download-btn";link.style.display="inline-block";link.style.marginTop="10px";
      const statusBox=$("suite-status");
      statusBox.replaceChildren(document.createTextNode("Reel export is ready as "+extension.toUpperCase()+" ("+(result.size/1048576).toFixed(1)+" MB). "+(isMp4?"Your browser supports MP4 recording. ":"This browser does not support MP4 recording, so WebM was created instead. ")));
      statusBox.append(link);
      setTimeout(()=>URL.revokeObjectURL(url),10*60*1000);
      // Also try the automatic download on browsers that support it.
      try{link.click();}catch(_){}
    }catch(e){
      say("Reel export failed: "+(e&&e.message?e.message:"Unknown browser error")+". Your original files are unchanged.","error");
    }finally{
      if(stopTimer)clearTimeout(stopTimer);
      if(raf)cancelAnimationFrame(raf);
      if(recorder&&recorder.state!=="inactive"){try{recorder.stop();}catch(_){}}
      if(ac)await ac.close().catch(()=>{});
      if(stream)stream.getTracks().forEach(t=>t.stop());
      btn.disabled=false;btn.textContent="Export vertical Reel (WebM)";
    }
  });

  // 5. Translation via server-side OpenRouter; key remains on the server.
  $("translate-run").addEventListener("click",async()=>{
    const text=$("translate-input").value.trim();if(!text)return say("Enter text to translate.","error");
    const btn=$("translate-run");btn.disabled=true;say("Translating…");
    try{const r=await fetch("/api/translate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text,target_language:$("translate-language").value})});const d=await r.json();if(!r.ok)throw Error(d.detail||"Translation failed.");$("translate-output").value=d.text||"";say("Translation ready. Review it before using it in a public post.","success");}
    catch(e){say(e.message,"error");}finally{btn.disabled=false;}
  });
  $("translate-to-main").addEventListener("click",()=>{if($("translate-output").value.trim()){$("script").value=$("translate-output").value;$("script").dispatchEvent(new Event("input",{bubbles:true}));say("Translated text copied to the main Voice Studio.","success");}});

  // 6. Audiobook maker: split chapters and generate one MP3 per chapter; ZIP via JSZip.
  let bookParts=[];
  $("book-split").addEventListener("click",()=>{
    const raw=$("book-text").value.trim();if(!raw)return say("Paste your book or story first.","error");
    const chunks=raw.split(/\n\s*\n/).map(s=>s.trim()).filter(Boolean);
    const sourceChapters=chunks.length>1?chunks:[raw];
    // Break every source chapter into provider-safe pieces (max 1,200 chars),
    // preserving word boundaries so long chapters never fail preflight validation.
    const chapters=[];
    sourceChapters.forEach((chapter)=>{
      let rest=chapter;
      while(rest.length>1200){
        let cut=rest.lastIndexOf(" ",1200);
        if(cut<600)cut=1200;
        chapters.push(rest.slice(0,cut).trim());
        rest=rest.slice(cut).trim();
      }
      if(rest)chapters.push(rest);
    });
    bookParts=chapters.slice(0,30).map((text,i)=>({title:"Chapter "+(i+1),text}));
    $("book-chapters").innerHTML=bookParts.map((x,i)=>'<div class="book-chapter"><label><input type="checkbox" checked data-book-index="'+i+'"> '+escapeHtml(x.title)+' · '+x.text.length+' characters</label><button type="button" class="library-button" data-book-edit="'+i+'">Preview</button></div>').join("");
    $("book-generate").disabled=!bookParts.length;say(bookParts.length+" chapter(s) prepared. Select chapters to generate.","success");
  });
  $("book-chapters").addEventListener("click",e=>{const b=e.target.closest("[data-book-edit]");if(b){const p=bookParts[Number(b.dataset.bookEdit)];if(p)say(p.title+": "+p.text.slice(0,220)+(p.text.length>220?"…":""),"info");}});
  $("book-generate").addEventListener("click",async()=>{
    const selected=[...$("book-chapters").querySelectorAll("[data-book-index]:checked")].map(x=>bookParts[Number(x.dataset.bookIndex)]).filter(Boolean);
    if(!selected.length)return say("Select at least one prepared chapter first.","error");
    if(selected.length>8)return say("Select up to 8 chapters per batch to stay within the free speech service limit. Generate the next batch after this one finishes.","error");
    const btn=$("book-generate");btn.disabled=true;btn.textContent="Generating…";const files=[];
    try{
      // Reuse the voice already loaded into the dropdown. Do not call the remote
      // voice-list endpoint again on every Generate click.
      let voice=$("book-voice").value;
      if(!voice){
        say("Loading narrator voices…");
        const list=await voices();fillVoiceSelect($("book-voice"),list);voice=$("book-voice").value||list[0]?.voice_id;
      }
      if(!voice)throw Error("No narrator voice is selected. Please choose a voice and try again.");
      for(let i=0;i<selected.length;i++){
        say("Generating "+selected[i].title+" ("+(i+1)+"/"+selected.length+")…");
        const b=await makeAudio(selected[i].text,voice,$("book-preset").value);
        files.push({name:"chapter-"+String(i+1).padStart(2,"0")+".mp3",blob:b});
      }
      if(window.JSZip){
        const zip=new JSZip();files.forEach(f=>zip.file(f.name,f.blob));
        zip.file("README.txt","SunoText audiobook chapters. Each chapter is a separate MP3 file.");
        say("Packaging "+files.length+" MP3 file(s)…");
        const out=await zip.generateAsync({type:"blob"});download(out,"sunotext-audiobook.zip");
        say(files.length+" chapter MP3 file(s) packaged into one ZIP.","success");
      } else {
        // Do not fail generation merely because the optional ZIP CDN is blocked.
        for(let i=0;i<files.length;i++){
          download(files[i].blob,files[i].name);
          if(i<files.length-1)await new Promise(resolve=>setTimeout(resolve,1200));
        }
        say(files.length+" chapter MP3 file(s) generated. Downloads started individually.","success");
      }
    }catch(e){say("Audiobook generation failed: "+(e.message||"Unknown error")+". Your selected chapters are still saved; you can retry.","error");}
    finally{btn.disabled=false;btn.textContent="Generate selected chapters";}
  });
  (async()=>{
    const select=$("book-voice");
    try{
      const list=await voices();fillVoiceSelect(select,list);
      say("Audiobook Maker ready. Prepare chapters, select them, then generate.","success");
    }catch(e){
      // Keep the control usable during a temporary voice-catalog outage. These
      // are valid Edge neural voice IDs; audio still depends on provider uptime.
      fillVoiceSelect(select,[
        {voice_id:"hi-IN-SwaraNeural",name:"Swara (Hindi)",locale:"hi-IN"},
        {voice_id:"hi-IN-MadhurNeural",name:"Madhur (Hindi)",locale:"hi-IN"},
        {voice_id:"en-US-AriaNeural",name:"Aria (English)",locale:"en-US"},
        {voice_id:"en-US-GuyNeural",name:"Guy (English)",locale:"en-US"}
      ]);
      say("Voice catalogue is temporarily unavailable. Fallback voices are shown; generation still requires the free speech provider to be online.","error");
    }
  })();
})();